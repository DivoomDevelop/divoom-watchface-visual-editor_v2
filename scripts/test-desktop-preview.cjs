const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

test("submission keeps small covers, downsizes large ones and fits the portrait watchface", async () => {
  const app = fs.readFileSync(require.resolve("../src/editor/app.js"), "utf8");
  const part = (from, to) => app.slice(app.indexOf(from), app.indexOf(to, app.indexOf(from)));
  const files = [];
  const draws = [];
  const ctx = vm.createContext({
    dom: { lanSharePreview: { files, focus() {}, setAttribute() {} }, lanShareError: {},
      lanShareMessage: { value: "Review update" }, canvas: {} },
    state: { width: 240, height: 320 },
    document: { createElement: () => ({
      getContext: () => ({ fillRect() {}, drawImage: (_, ...args) => draws.push(args) }),
      toBlob(done, type) {
        assert.equal(type, "image/jpeg");
        assert.equal(this.width, this.height);
        done(new Blob([String(this.width)]));
      }
    }) },
    URL: { createObjectURL: () => "blob:test", revokeObjectURL() {} },
    loadImageByObjectUrl: async () => files[0],
    renderWatchface() {}, setNodeText() {}, t: key => key
  });
  vm.runInContext(part("async function renderLanPreview(", "async function resolveLanMultipartDialSecondPart(")
    + part("async function submissionFields(", "function acquireLanSubmission("), ctx);
  const submit = mode => ctx.submissionFields({ mode, supportsPreview: true, support: false });
  assert.equal((await submit("review")).preview, null);
  for (const [input, output] of [[0, 500], [64, 64], [480, 480], [500, 500], [1024, 500]]) {
    files[0] = input ? { naturalWidth: input, naturalHeight: input } : null;
    const { preview } = await submit("create");
    assert.deepEqual(Array.from(preview, file => file.name), ["preview/app.jpg", "preview/device.jpg"]);
    for (const file of preview) assert.equal(Buffer.from(file.data).toString(), String(output));
    assert.deepEqual(draws.at(-1), input ? [0, 0, output, output] : [62.5, 0, 375, 500]);
  }
  files[0] = { naturalWidth: 800, naturalHeight: 600 };
  assert.equal(await submit("create"), null);
});
