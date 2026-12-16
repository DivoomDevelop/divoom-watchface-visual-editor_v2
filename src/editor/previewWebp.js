// The browser's canvas encoder only produces still images. Rebuild the animation
// from composited frames, preserving the original ANIM loop count and ANMF delays.
function chunks(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const list = [];
  for (let i = 12; i + 8 <= bytes.length;) {
    const size = view.getUint32(i + 4, true);
    const end = i + 8 + size;
    if (end > bytes.length) throw new Error("Truncated WebP");
    list.push({ tag: String.fromCharCode(...bytes.subarray(i, i + 4)), data: bytes.subarray(i + 8, end) });
    i = end + (size & 1);
  }
  return list;
}

function chunk(tag, data) {
  const bytes = new Uint8Array(8 + data.length + (data.length & 1));
  bytes.set(new TextEncoder().encode(tag));
  new DataView(bytes.buffer).setUint32(4, data.length, true);
  bytes.set(data, 8);
  return bytes;
}

function encodeStill(canvas, quality) {
  return new Promise((resolve, reject) => canvas.toBlob(
    blob => blob?.type === "image/webp" ? resolve(blob) : reject(new Error("WebP encoding failed")),
    "image/webp", quality
  ));
}

export async function resizePreviewWebp(bytes, image, size, render, limit) {
  const parts = chunks(bytes);
  const timing = parts.filter(c => c.tag === "ANMF");
  const anim = parts.find(c => c.tag === "ANIM");
  const qualities = [0.92, 0.78, 0.58, 0.36, 0.18];
  if (!anim && !timing.length) {
    const canvas = render(image, size);
    for (const quality of qualities) {
      const blob = await encodeStill(canvas, quality);
      if (blob.size < limit) return blob;
    }
    return null;
  }
  if (anim?.data.length !== 6 || !timing.length || timing.some(frame => frame.data.length < 16)) {
    throw new Error("Invalid WebP animation");
  }
  const decoder = new ImageDecoder({ data: bytes, type: "image/webp", preferAnimation: true });
  try {
    await decoder.tracks.ready;
    if (decoder.tracks.selectedTrack.frameCount !== timing.length) throw new Error("Incomplete animation");
    const side = [(size - 1) & 255, (size - 1) >> 8, 0];
    const header = chunk("VP8X", new Uint8Array([0x12, 0, 0, 0, ...side, ...side]));
    const loop = chunk("ANIM", anim.data);
    for (const quality of qualities) {
      const frames = [];
      let length = 12 + header.length + loop.length;
      for (let i = 0; i < timing.length; i++) {
        const { image: frame } = await decoder.decode({ frameIndex: i, completeFramesOnly: true });
        let canvas;
        try { canvas = render(frame, size); } finally { frame.close(); }
        const blob = await encodeStill(canvas, quality);
        const payload = chunks(new Uint8Array(await blob.arrayBuffer()))
          .filter(c => ["VP8 ", "VP8L", "ALPH"].includes(c.tag))
          .map(c => chunk(c.tag, c.data));
        const data = new Uint8Array(16 + payload.reduce((sum, p) => sum + p.length, 0));
        data.set([...side, ...side], 6);
        data.set(timing[i].data.subarray(12, 15), 12);
        data[15] = 2; // Replace the entire canvas, including transparent pixels.
        let pos = 16;
        for (const part of payload) { data.set(part, pos); pos += part.length; }
        const encoded = chunk("ANMF", data);
        length += encoded.length;
        if (length >= limit) break;
        frames.push(encoded);
      }
      if (frames.length === timing.length) {
        const riff = new TextEncoder().encode("RIFF    WEBP");
        new DataView(riff.buffer).setUint32(4, length - 8, true);
        return new Blob([riff, header, loop, ...frames], { type: "image/webp" });
      }
    }
    return null;
  } finally {
    decoder.close();
  }
}
