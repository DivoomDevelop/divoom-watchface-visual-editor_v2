const EXTERNAL_REQUEST_APP_TYPE = 33;
export const DEFAULT_REQUEST_INTERVAL = 1800;
export const MAX_REQUEST_INTERVAL = 2147483647;
export const MAX_REQUEST_URL_BYTES = 240;

function isExternalRequestApp(app) {
  return Number(app?.DivoomAppType) === EXTERNAL_REQUEST_APP_TYPE;
}

export function isRequestInterval(value) {
  return Number.isInteger(value) && value >= 10 && value <= MAX_REQUEST_INTERVAL;
}

export function isRequestUrl(value) {
  if (value === "localrequest" || value === "") return true;
  if (!/^https?:\/\/[^/?#]/i.test(value) || /[\s\u0000-\u001f\u007f]/u.test(value) ||
      new TextEncoder().encode(value).length > MAX_REQUEST_URL_BYTES) return false;
  try {
    const url = new URL(value);
    // This address activates a provider-specific request during firmware clock setup.
    const usesLegacySetup = url.hostname === "open.douyin.com" &&
      url.pathname.startsWith("/data/external/user/fans");
    return Boolean(url.hostname) && !usesLegacySetup;
  } catch {
    return false;
  }
}

export function readExternalRequest(config) {
  const app = Array.isArray(config.AppList) ? config.AppList.find(isExternalRequestApp) : null;
  const url = config.RequestUrlAddr ?? app?.UrlInfo;
  const seconds = Number(config.RequestTime ?? app?.UpdateTime);
  return {
    url: typeof url === "string" ? url.trim() : undefined,
    seconds: isRequestInterval(seconds) ? seconds : DEFAULT_REQUEST_INTERVAL
  };
}

export function writeExternalRequest(config, url, seconds) {
  config.RequestUrlAddr = url;
  config.RequestTime = seconds;
  const apps = Array.isArray(config.AppList) ? [...config.AppList] : [];
  if (apps.length === 1 && Array.isArray(apps[0]?.ItemList)) {
    config.AppList = [{...apps[0],UrlInfo:url,UpdateTime:url ? seconds : 0}];
    return;
  }
  const index = apps.findIndex(isExternalRequestApp);
  if (url) {
    const app = {
      AppID: Math.max(0, ...apps.map((entry) => Number(entry?.AppID) || 0)) + 1,
      AppName: "No Select",
      ...apps[index],
      DivoomAppType: EXTERNAL_REQUEST_APP_TYPE,
      UrlInfo: url,
      UpdateTime: seconds
    };
    if (index >= 0) apps[index] = app;
    else apps.push(app);
  } else if (index >= 0) {
    apps.splice(index, 1);
  } else {
    return;
  }
  config.AppList = apps;
  config.AppNum = apps.length;
}

export function createExternalRequestFields(config) {
  const { url, seconds } = readExternalRequest(config);
  return url ? { RequestUrlAddr: url, RequestTime: seconds } : {};
}

export function externalRequestSnapshot(config) {
  const { url, seconds } = readExternalRequest(config);
  if (url === undefined) return null;
  return JSON.stringify(url ? [url, seconds] : []);
}

export function patchExternalRequestFields(config, deviceConfig) {
  const local = readExternalRequest(config);
  const remote = readExternalRequest(deviceConfig);
  // A missing URL may mean the device could not read its legacy app configuration.
  if (local.url === undefined ||
      (local.url === remote.url && (!local.url || local.seconds === remote.seconds))) return {};
  return local.url ? { RequestUrlAddr: local.url, RequestTime: local.seconds } : { RequestUrlAddr: "" };
}
