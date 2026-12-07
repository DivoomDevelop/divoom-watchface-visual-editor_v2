const { spawn } = require("node:child_process");
const { createHash } = require("node:crypto");
const { createReadStream, createWriteStream } = require("node:fs");
const fs = require("node:fs/promises");
const path = require("node:path");
const { Transform, Readable } = require("node:stream");
const { pipeline } = require("node:stream/promises");

const GITHUB_REPOSITORY = /^[a-z\d][a-z\d-]*\/[a-z\d_][a-z\d_.-]*$/i;

function compareVersions(left, right) {
  const a = left.split(".").map(Number);
  const b = right.split(".").map(Number);
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

function selectUpdate(releases, currentVersion, suffix, { repository, productPrefix }) {
  const releasesUrl = `https://github.com/${repository}/releases`;
  let latest = null;
  for (const release of releases) {
    const tag = release?.tag_name;
    if (release?.draft !== false || !release.published_at ||
        typeof tag !== "string" || !/^[\w.-]+$/.test(tag) || !Array.isArray(release.assets)) continue;
    for (const asset of release.assets) {
      if (typeof asset?.name !== "string" || !asset.name.startsWith(productPrefix) ||
          !asset.name.endsWith(suffix)) continue;
      const version = asset.name.slice(productPrefix.length, -suffix.length);
      if (!/^(?:0|[1-9]\d{0,8})(?:\.(?:0|[1-9]\d{0,8})){2}$/.test(version) ||
          compareVersions(version, currentVersion) <= 0 ||
          (latest && compareVersions(version, latest.version) <= 0)) continue;
      const url = `${releasesUrl}/download/${tag}/${asset.name}`;
      if (asset.state !== "uploaded" || asset.browser_download_url !== url ||
          !Number.isSafeInteger(asset.size) || asset.size <= 0 ||
          typeof asset.digest !== "string" || !/^sha256:[a-f0-9]{64}$/.test(asset.digest)) continue;
      latest = { version, prerelease: release.prerelease === true, url, size: asset.size,
        sha256: asset.digest.slice(7), releaseUrl: `${releasesUrl}/tag/${tag}` };
    }
  }
  return latest;
}

async function downloadInstaller(update, destination, fetch, reportProgress) {
  const response = await fetch(update.url, { signal: AbortSignal.timeout(30 * 60_000) });
  if (!response.ok || !response.body) throw new Error(`Installer download failed (HTTP ${response.status})`);
  const hash = createHash("sha256");
  let received = 0;
  let percent = 0;
  const verify = new Transform({
    transform(chunk, _encoding, callback) {
      received += chunk.length;
      if (received > update.size) {
        callback(new Error("Installer exceeds its published size"));
        return;
      }
      hash.update(chunk);
      const nextPercent = Math.min(99, Math.floor(received / update.size * 100));
      if (nextPercent !== percent) {
        percent = nextPercent;
        reportProgress(percent);
      }
      callback(null, chunk);
    }
  });
  await pipeline(Readable.fromWeb(response.body), verify, createWriteStream(destination, { flags: "wx" }));
  if (received !== update.size || hash.digest("hex") !== update.sha256) {
    throw new Error("Installer does not match its published SHA-256 digest and size");
  }
}

async function launchWindowsInstaller(installer, app, shell) {
  const uninstaller = path.join(path.dirname(app.getPath("exe")), `Uninstall ${app.getName()}.exe`);
  const installed = await fs.stat(uninstaller).then(info => info.isFile(), error => {
    if (error.code === "ENOENT") return false;
    throw error;
  });
  if (installed) {
    try {
      await new Promise((resolve, reject) => {
        const child = spawn(installer, ["--updated", "/S", "--force-run"], {
          detached: true, stdio: "ignore", windowsHide: true
        });
        child.once("error", reject);
        child.once("spawn", () => { child.unref(); resolve(); });
      });
      return;
    } catch (error) {
      if (error.code !== "EACCES" && error.code !== "UNKNOWN") throw error;
    }
  }
  const error = await shell.openPath(installer);
  if (error) throw new Error(error);
}

function createDesktopUpdater({ app, shell, fetch, notify, repository, productPrefix,
  platform = process.platform, arch = process.arch,
  launchInstaller = launchWindowsInstaller }) {
  const canInstall = platform === "win32" && arch === "x64";
  const suffix = canInstall ? "-win-x64-setup.exe"
    : platform === "darwin" && ["arm64", "x64"].includes(arch) ? `-mac-${arch}.dmg` : "";
  const enabled = app.isPackaged && !!suffix && GITHUB_REPOSITORY.test(repository);
  const releasesApi = `https://api.github.com/repos/${repository}/releases?per_page=100`;
  let update = null;
  let state = { currentVersion: app.getVersion(), enabled, canInstall, status: "idle" };
  const installer = path.join(app.getPath("userData"), "desktop-updates", "pending.exe");
  const cleanPreviousInstaller = enabled && canInstall
    ? fs.rm(installer, { force: true }).catch(() => {}) : Promise.resolve();

  function setStatus(status, percent = 0) {
    state = { ...state, status, percent, version: update?.version, prerelease: update?.prerelease };
    notify(state);
  }

  async function check() {
    if (!enabled || ["checking", "downloading", "ready", "installing"].includes(state.status)) return state;
    setStatus("checking");
    try {
      const response = await fetch(releasesApi, {
        headers: { Accept: "application/vnd.github+json" },
        signal: AbortSignal.timeout(15_000),
        redirect: "error"
      });
      if (!response.ok) throw new Error(`GitHub Releases returned HTTP ${response.status}`);
      const releases = await response.json();
      if (!Array.isArray(releases)) throw new Error("GitHub Releases did not return a release list");
      update = selectUpdate(releases, state.currentVersion, suffix, { repository, productPrefix });
      setStatus(update ? "available" : "current");
    } catch (error) {
      update = null;
      console.warn("Desktop update check failed:", error.message);
      setStatus("checkFailed");
    }
    return state;
  }

  async function apply() {
    if (!enabled || !update || !["available", "applyFailed"].includes(state.status)) return state;
    if (!canInstall) {
      try {
        await shell.openExternal(update.releaseUrl);
        setStatus("available");
      } catch (error) {
        console.warn("Could not open desktop release:", error.message);
        setStatus("applyFailed");
      }
      return state;
    }
    setStatus("downloading");
    try {
      await cleanPreviousInstaller;
      await fs.mkdir(path.dirname(installer), { recursive: true });
      await fs.rm(installer, { force: true });
      await downloadInstaller(update, installer, fetch, percent => setStatus("downloading", percent));
      setStatus("ready");
    } catch (error) {
      await fs.rm(installer, { force: true }).catch(() => {});
      console.warn("Desktop update could not be downloaded:", error.message);
      setStatus("applyFailed");
    }
    return state;
  }

  async function install() {
    if (!enabled || !canInstall || state.status !== "ready") return state;
    setStatus("installing");
    try {
      const { size } = await fs.stat(installer);
      if (size !== update.size) throw new Error("Downloaded installer size changed before launch");
      const hash = createHash("sha256");
      for await (const chunk of createReadStream(installer)) hash.update(chunk);
      if (hash.digest("hex") !== update.sha256) throw new Error("Downloaded installer changed before launch");
      await launchInstaller(installer, app, shell);
      setImmediate(() => app.quit());
    } catch (error) {
      await fs.rm(installer, { force: true }).catch(() => {});
      console.warn("Desktop update could not be installed:", error.message);
      setStatus("applyFailed");
    }
    return state;
  }

  return { getState: () => state, check, apply, install };
}

function bindDesktopUpdates({ ipcMain, getWindow, origin, autoCheck = true, ...options }) {
  const updates = createDesktopUpdater({
    ...options,
    notify(state) {
      const window = getWindow();
      if (window && !window.isDestroyed()) window.webContents.send("desktop-update:state", state);
    }
  });
  const commands = { "get-state": updates.getState, check: updates.check,
    apply: updates.apply, install: updates.install };
  for (const [command, handler] of Object.entries(commands)) {
    ipcMain.handle(`desktop-update:${command}`, (event) => {
      if (event.sender !== getWindow()?.webContents || event.senderFrame?.parent ||
          event.senderFrame?.url !== `${origin}/`) throw new Error("Invalid desktop update request");
      return handler();
    });
  }
  if (autoCheck) void updates.check();
}

module.exports = { bindDesktopUpdates, createDesktopUpdater, selectUpdate };
