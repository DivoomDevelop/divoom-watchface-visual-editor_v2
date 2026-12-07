const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const { createDesktopUpdater, selectUpdate } = require("../desktop/updates.cjs");

const product = { repository: "DivoomDevelop/divoom-watchface-visual-editor_v2", productPrefix: "TimeFrame-Watchface-Editor-" };
const REPO = `https://github.com/${product.repository}/releases`;
const WINDOWS = "-win-x64-setup.exe";
const MAC = "-mac-arm64.dmg";
const bytes = Buffer.from("installer bytes");

function release(version, { suffix = WINDOWS, tag = `test-${version}`, draft = false } = {}) {
  const name = `${product.productPrefix}${version}${suffix}`;
  return {
    tag_name: tag, draft, prerelease: true, published_at: "2026-12-07T08:00:00Z",
    assets: [{
      name, state: "uploaded", size: bytes.length,
      digest: `sha256:${createHash("sha256").update(bytes).digest("hex")}`,
      browser_download_url: `${REPO}/download/${tag}/${name}`
    }]
  };
}

test("chooses the highest compatible published version by asset name, including dated prereleases", () => {
  const foreign = release("8.0.0");
  foreign.assets[0].browser_download_url = "https://example.com/installer.exe";
  const incomplete = release("7.0.0");
  incomplete.assets[0].digest = null;
  const releases = [release("1.2.9"), release("9.0.0", { draft: true }), release("1.2.10"),
    release("6.0.0", { suffix: MAC }), foreign, incomplete, release("2.0.0", { tag: "../invalid" })];
  assert.equal(selectUpdate(releases, "1.2.8", WINDOWS, product)?.version, "1.2.10");
  assert.equal(selectUpdate(releases, "1.2.10", WINDOWS, product), null);
  assert.equal(selectUpdate(releases, "1.2.10", MAC, product)?.version, "6.0.0");
});

test("Windows verifies the whole download before launching, allows retry, and quits only after a launch", async (t) => {
  const userData = await fs.mkdtemp(path.join(os.tmpdir(), "astrotoo-update-test-"));
  t.after(() => fs.rm(userData, { recursive: true, force: true }));
  let validBytes = false;
  let downloads = 0;
  let launches = 0;
  let quit;
  const quitCalled = new Promise((resolve) => { quit = resolve; });
  const statuses = [];
  const updater = createDesktopUpdater({
    ...product,
    app: { isPackaged: true, getVersion: () => "0.1.1", getPath: () => userData, quit },
    platform: "win32", arch: "x64",
    fetch: async (url) => {
      if (url === `https://api.github.com/repos/${product.repository}/releases?per_page=100`) {
        return Response.json([release("0.1.2")]);
      }
      assert.equal(url, release("0.1.2").assets[0].browser_download_url);
      downloads += 1;
      return new Response(validBytes ? bytes : Buffer.alloc(bytes.length));
    },
    launchInstaller: async (filename) => {
      launches += 1;
      assert.deepEqual(await fs.readFile(filename), bytes);
    },
    notify: ({ status }) => statuses.push(status)
  });
  assert.equal((await updater.apply()).status, "idle");
  assert.equal((await updater.install()).status, "idle");
  assert.equal((await updater.check()).status, "available");
  assert.equal((await updater.apply()).status, "applyFailed");
  assert.equal(launches, 0);
  assert.deepEqual(await fs.readdir(path.join(userData, "desktop-updates")), []);
  validBytes = true;
  const first = updater.apply();
  assert.equal((await updater.apply()).status, "downloading");
  assert.equal((await updater.install()).status, "downloading");
  assert.equal((await first).status, "ready");
  assert.equal(launches, 0);
  assert.equal((await updater.check()).status, "ready");
  await fs.writeFile(path.join(userData, "desktop-updates", "pending.exe"), Buffer.alloc(bytes.length));
  assert.equal((await updater.install()).status, "applyFailed");
  assert.equal(launches, 0);
  assert.equal((await updater.apply()).status, "ready");
  assert.equal((await updater.install()).status, "installing");
  await quitCalled;
  assert.equal(launches, 1);
  assert.equal(downloads, 3);
  assert.equal(statuses.at(-1), "installing");
});

test("Mac opens the compatible GitHub release page without downloading a Windows installer", async () => {
  const opened = [];
  const updater = createDesktopUpdater({
    ...product,
    app: { isPackaged: true, getVersion: () => "0.1.1", getPath: () => os.tmpdir() },
    platform: "darwin", arch: "arm64", notify() {},
    fetch: async (url) => {
      assert.equal(url, `https://api.github.com/repos/${product.repository}/releases?per_page=100`);
      return Response.json([release("0.1.3"), release("0.1.2", { suffix: MAC })]);
    },
    shell: { openExternal: async url => opened.push(url) }
  });
  assert.equal((await updater.check()).version, "0.1.2");
  await updater.apply();
  assert.deepEqual(opened, [`${REPO}/tag/test-0.1.2`]);
});
