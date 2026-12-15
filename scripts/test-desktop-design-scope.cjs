const test = require("node:test");
const assert = require("node:assert/strict");

test("local drafts are shared and uploaded designs keep separate device histories", async (t) => {
  const store = await import("../src/editor/localWatchfacesStore.js");
  const values = new Map();
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value)
  } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  });

  values.set(store.STORAGE_KEY, JSON.stringify([
    { id: "draft", deviceClockIds: {} },
    { id: "download", downloadedDeviceId: 11 },
    { id: "edited", deviceClockIds: { 22: 60001 } },
    { id: "both", config: { ClockId: 60001 }, deviceClockIds: { 11: 60001, 22: 60002 },
      syncedExternalRequests: { 11: "a", 22: "b" } }
  ]));
  const visible = device => store.listWatchfaces().filter(row => store.visibleOnDevice(row, device));
  assert.deepEqual(visible(0).map(row => row.id), ["draft"]);
  assert.deepEqual(visible(11).map(row => row.id), ["draft", "download", "both"]);
  const [draft, edited, copy] = visible("22");
  assert.equal(draft.id, "draft");
  assert.equal(edited.id, "edited");
  assert.notEqual(copy.id, "both");
  assert.equal(copy.config.ClockId, 60002);
  assert.deepEqual(copy.syncedExternalRequests, { 22: "b" });
  store.upsert({ ...copy, name: "independent" });
  assert.equal(store.getWatchface("both").name, undefined);
  store.removeWatchface("both");
  assert.equal(store.getWatchface(copy.id).name, "independent");
  assert.equal(store.visibleOnDevice(store.getWatchface(copy.id), 11), false);
});
