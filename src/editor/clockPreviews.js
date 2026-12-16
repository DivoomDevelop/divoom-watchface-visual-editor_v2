import { resizePreviewWebp } from "./previewWebp.js";

const MAX_APP_SIDE = 500;
const MAX_BYTES = 500 * 1024; // Firmware rejects lengths >= 500 KiB.

function render(source, width, height, crop = false) {
  const w = source.naturalWidth || source.displayWidth || source.width;
  const h = source.naturalHeight || source.displayHeight || source.height;
  if (!w || !h) throw new Error("Missing preview dimensions");
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  if (crop) {
    const side = Math.min(w, h);
    ctx.drawImage(source, (w - side) / 2, (h - side) / 2, side, side, 0, 0, width, height);
  } else {
    // Fit the whole portrait face even on the square App cover.
    const scale = Math.min(width / w, height / h);
    ctx.fillStyle = "#141c2b";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(source, (width - w * scale) / 2, (height - h * scale) / 2, w * scale, h * scale);
  }
  return canvas;
}

async function jpeg(canvas) {
  for (const quality of [0.95, 0.85, 0.75]) {
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", quality));
    if (blob?.size && blob.size < MAX_BYTES) return blob;
  }
  throw new Error("Preview JPEG encoding failed");
}

export async function customAppPreview(image, bytes, mime) {
  const { naturalWidth: w, naturalHeight: h } = image;
  const size = Math.min(w, h, MAX_APP_SIDE);
  if (!size || !["image/jpeg", "image/webp", "image/png"].includes(mime)) throw new Error("Invalid preview");
  if (w === size && h === size && bytes.length < MAX_BYTES && mime !== "image/png") {
    return new Blob([bytes], { type: mime });
  }
  const square = (source, side) => render(source, side, side, true);
  if (mime === "image/webp") {
    const blob = await resizePreviewWebp(bytes, image, size, square, MAX_BYTES);
    if (!blob) throw new Error("WebP preview exceeds size limit");
    return blob;
  }
  return jpeg(square(image, size));
}

export async function clockPreviews(snapshot, customApp = null) {
  const app = customApp || await jpeg(render(snapshot, MAX_APP_SIDE, MAX_APP_SIDE));
  const device = await jpeg(render(snapshot, 214, 342));
  // These are fixed firmware tar keys. Content is identified by its signature.
  return [
    { name: "preview/app.jpg", data: new Uint8Array(await app.arrayBuffer()) },
    { name: "preview/device.jpg", data: new Uint8Array(await device.arrayBuffer()) }
  ];
}
