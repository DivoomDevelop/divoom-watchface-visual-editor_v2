const assert = require("node:assert/strict");
const test = require("node:test");
const requests = import("../src/editor/externalRequest.js");

test("imports an AstroToo type 33 app and preserves other apps when the URL is edited or cleared", async () => {
  const { readExternalRequest, writeExternalRequest } = await requests;
  const otherApp = { AppID: 8, DivoomAppType: 14, Config: "original" };
  const config = {
    AppNum: 2,
    AppList: [otherApp, { AppID: 9, DivoomAppType: "33", UrlInfo: "localrequest", UpdateTime: "30" }]
  };
  assert.deepEqual(readExternalRequest(config), { url: "localrequest", seconds: 30 });
  writeExternalRequest(config, "https://example.com/data.json", 10);
  assert.equal(config.AppList[1].AppID, 9);
  assert.equal(config.AppList[1].UpdateTime, 10);
  writeExternalRequest(config, "", 10);
  assert.deepEqual(config.AppList, [otherApp]);
  assert.equal(config.AppNum, 1);
  assert.equal(config.RequestUrlAddr, "");
});

test("encodes LAN creation, interval changes and explicit clearing", async () => {
  const { createExternalRequestFields, externalRequestSnapshot, patchExternalRequestFields } = await requests;
  const url = "https://example.com/data.json";
  const config = { RequestUrlAddr: url, RequestTime: "15" };
  assert.deepEqual(createExternalRequestFields(config), { RequestUrlAddr: url, RequestTime: 15 });
  assert.deepEqual(patchExternalRequestFields(config, config), {});
  assert.deepEqual(patchExternalRequestFields(config, { ...config, RequestTime: 60 }),
    { RequestUrlAddr: url, RequestTime: 15 });
  assert.deepEqual(patchExternalRequestFields({ RequestUrlAddr: "" }, config), { RequestUrlAddr: "" });
  assert.deepEqual(patchExternalRequestFields({ RequestUrlAddr: "" }, { AppNum: 1 }), { RequestUrlAddr: "" });
  assert.deepEqual(patchExternalRequestFields({ RequestUrlAddr: "" }, { AppNum: 0 }), { RequestUrlAddr: "" });
  assert.deepEqual(patchExternalRequestFields({ RequestUrlAddr: "" }, { RequestUrlAddr: "", AppNum: 0 }), {});
  assert.deepEqual(patchExternalRequestFields({}, config), {});
  assert.deepEqual(createExternalRequestFields({ RequestTime: 10 }), {});
  assert.deepEqual(createExternalRequestFields({ RequestUrlAddr: url, RequestTime: 9 }),
    { RequestUrlAddr: url, RequestTime: 1800 });
  assert.equal(externalRequestSnapshot({}), null);
  assert.equal(externalRequestSnapshot({ RequestUrlAddr: "", RequestTime: 10 }), "[]");
});

test("accepts HTTP(S) and localrequest inputs within the firmware limits", async () => {
  const { isRequestUrl, isRequestInterval } = await requests;
  assert.equal(isRequestUrl("http://192.168.1.2:8080/data?unit=c"), true);
  assert.equal(isRequestUrl("localrequest"), true);
  assert.equal(isRequestUrl("https:///data"), false);
  assert.equal(isRequestUrl("https://example.com/a b"), false);
  const base = "https://example.com/";
  assert.equal(isRequestUrl(base + "x".repeat(240 - base.length)), true);
  assert.equal(isRequestUrl(base + "x".repeat(241 - base.length)), false);
  assert.equal(isRequestUrl(base + "é".repeat(111)), false);
  assert.equal(isRequestUrl("https://open.douyin.com/data/external/user/fans"), false);
  assert.equal(isRequestUrl("https://open.douyin.com.example.com/data"), true);
  assert.equal(isRequestUrl("file:///data"), false);
  assert.equal(isRequestInterval(10), true);
  assert.equal(isRequestInterval(10.5), false);
  assert.equal(isRequestInterval(2147483648), false);
});
