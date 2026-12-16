const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

test("submission keeps small covers, downsizes large ones and fits the portrait watchface", async (t) => {
  const app = fs.readFileSync(require.resolve("../src/editor/app.js"), "utf8");
  const part = (from, to) => app.slice(app.indexOf(from), app.indexOf(to, app.indexOf(from)));
  const { clockPreviews, customAppPreview } = await import("../src/editor/clockPreviews.js");
  const files = [];
  const draws = [];
  const ctx = vm.createContext({
    Blob, clockPreviews, customAppPreview, inferImageMimeFromBuffer: () => files[0].mime,
    loadCurrentAppPreview: async () => files[0],
    dom: { lanPreviewReset: { checked: false }, lanSharePreview: { files, focus() {}, setAttribute() {} }, lanShareError: {},
      lanShareMessage: { value: "Review update" }, canvas: {} },
    state: { width: 800, height: 1280 },
    document: { createElement: () => ({
      getContext: () => ({ fillRect() {}, drawImage: (_, ...args) => draws.push(args) }),
      toBlob(done, type) {
        assert.equal(type, "image/jpeg");
        done(new Blob([this.width + "x" + this.height]));
      }
    }) },
    URL: { createObjectURL: () => "blob:test", revokeObjectURL() {} },
    loadImageByObjectUrl: async () => files[0],
    renderWatchface() {}, setNodeText() {}, t: key => key
  });
  const previous = global.document;
  global.document = ctx.document;
  t.after(() => { if (previous) global.document = previous; else delete global.document; });
  vm.runInContext(part("async function renderLanPreviewFromWatchface(", "async function resolveLanMultipartDialSecondPart(")
    + part("async function submissionFields(", "function acquireLanSubmission("), ctx);
  const submit = mode => ctx.submissionFields({ mode, supportsPreview: true, support: false });
  assert.equal((await ctx.submissionFields({ mode: "create", supportsPreview: false })).preview, null);
  const bytes = new TextEncoder().encode("original");
  for (const [w, h, output] of [[0, 0, "500x500"], [64, 64, "original"], [500, 500, "original"],
    [1024, 1024, "500x500"], [800, 600, "500x500"], [240, 540, "240x240"]]) {
    files[0] = w ? { naturalWidth: w, naturalHeight: h, mime: "image/jpeg", arrayBuffer: () => bytes } : null;
    draws.length = 0;
    const { preview } = await submit("create");
    assert.deepEqual(Array.from(preview, file => file.name), ["preview/app.jpg", "preview/device.jpg"]);
    assert.equal(Buffer.from(preview[0].data).toString(), output);
    assert.equal(Buffer.from(preview[1].data).toString(), "214x342");
    assert.deepEqual(draws.at(-1).map(n => +n.toFixed(5)), [0.125, 0, 213.75, 342]);
    if (!w) assert.deepEqual(draws[1], [93.75, 0, 312.5, 500]);
    if (w === 800) assert.deepEqual(draws[0], [100, 0, 600, 600, 0, 0, 500, 500]);
    if (w === 240) assert.deepEqual(draws[0], [0, 150, 240, 240, 0, 0, 240, 240]);
  }
  files[0] = { naturalWidth: 180, naturalHeight: 180, mime: "image/webp", arrayBuffer: () => bytes };
  assert.deepEqual((await submit("review")).preview[0].data, bytes);
  files[0].mime = "image/gif";
  assert.equal(await submit("create"), null);
});
