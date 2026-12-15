export const STORAGE_KEY = "divoom_local_watchfaces_v1";
export const LAST_ACTIVE_ID_KEY = "divoom_last_active_watchface_id";
/** Stable id for the bundled 「立体方块2」preset seeded on first launch (empty library). */
export const BUNDLED_STARTER_WATCHFACE_ID = "wf-bundled-starter-v1";

function bindings(row) {
  return Object.entries(row.deviceClockIds || {}).filter(([, clock]) =>
    Number.isSafeInteger(Number(clock)) && Number(clock) > 0);
}

export function visibleOnDevice(row, deviceId) {
  if (!row) return false;
  const links = bindings(row);
  return links.length ? links.some(([id]) => id === String(deviceId))
    : !row.downloadedDeviceId || String(row.downloadedDeviceId) === String(deviceId);
}

// Keep the first local id. Stable suffixes let reads and subsequent saves
// address each old multi-device copy without rewriting the library on read.
function splitDeviceCopies(row) {
  const links = bindings(row);
  const clockId = Number(row.config?.ClockId);
  if (!links.length && row.downloadedDeviceId && Number.isSafeInteger(clockId) && clockId > 0) {
    return [{ ...row, deviceClockIds: { [row.downloadedDeviceId]: clockId } }];
  }
  if (links.length < 2) return [row];
  return links.map(([device, clock], i) => ({
    ...row, id: i ? row.id + "-device-" + device : row.id,
    config: { ...row.config, ClockId: Number(clock) }, deviceClockIds: { [device]: Number(clock) },
    downloadedDeviceId: row.downloadedDeviceId ? Number(device) : undefined,
    syncedExternalRequests: { [device]: row.syncedExternalRequests?.[device] }
  }));
}

export function listWatchfaces() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.flatMap(splitDeviceCopies) : [];
  } catch {
    return [];
  }
}

function writeAll(arr) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(arr));
}

export function cacheDeviceDesigns(deviceId, records, activeId) {
  const rows = listWatchfaces();
  const byClock = new Map();
  for (const row of rows) {
    const clock = Number(row.deviceClockIds?.[deviceId]);
    if (clock && (!byClock.has(clock) || !row.downloadedDeviceId || row.id === activeId)) byClock.set(clock, row);
  }
  let changed = false;
  for (const record of records) {
    const clock = Number(record.deviceClockIds[deviceId]);
    const old = byClock.get(clock);
    // Edited copies keep their binding but must not be overwritten by a download.
    if (old && (old.id === activeId || old.downloadedDeviceId !== deviceId)) continue;
    const next = { ...record, downloadedDeviceId: deviceId };
    if (old) Object.assign(old, next, { id: old.id });
    else {
      rows.push(next);
      byClock.set(clock, next);
    }
    changed = true;
  }
  if (changed) writeAll(rows);
}

export function upsert(record) {
  const arr = listWatchfaces();
  const next = { ...record, updatedAt: record.updatedAt || Date.now() };
  const i = arr.findIndex((x) => x.id === next.id);
  if (i >= 0) arr[i] = next;
  else arr.push(next);
  arr.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  writeAll(arr);
}

export function removeWatchface(id) {
  writeAll(listWatchfaces().filter((x) => x.id !== id));
}

export function getWatchface(id) {
  return listWatchfaces().find((x) => x.id === id) || null;
}

export function setLastActiveId(id) {
  try {
    if (id) localStorage.setItem(LAST_ACTIVE_ID_KEY, String(id));
    else localStorage.removeItem(LAST_ACTIVE_ID_KEY);
  } catch {
    /* ignore */
  }
}

export function getLastActiveId() {
  try {
    return localStorage.getItem(LAST_ACTIVE_ID_KEY) || "";
  } catch {
    return "";
  }
}

export function newWatchfaceId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `wf_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}
