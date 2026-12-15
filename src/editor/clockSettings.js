import {t} from "../i18n/index.js";

export function displayLabel(id) {
  const d = Number(id);
  const def = definition(d);
  if (!def) return "";
  if (component(d)) return t("tf.components");
  if (album(d)) return d===234 ? t("tf.defaultAlbum") : t("disp.cat.album")+" "+def.key.slice(12);
  if (d===346) return t("tf.title");
  if (def.type===0) return t("tf.text")+" "+(def.key.slice("UserMessage".length)||1)+
    (d>=410 && d<=419 ? " · "+t("tf.wrap") : d>=291 && d<=296 ? " · "+t("tf.reminder") : "");
  const keys = {20:"countdown",41:"start",52:"date",43:"timeStyle",42:"dateStyle"};
  return t("tf."+({75:"cityHour",76:"cityMinute",77:"cityName"}[d] || keys[def.type]));
}

// The numeric display type selects a firmware reader, not the APP item type.
export const component = d => d >= 261 && d < 280;
export const album = d => d === 234 || d === 446 || d === 447 ||
  (d >= 394 && d <= 396) || (d >= 429 && d <= 444);
export const MAX_COMPONENTS = 20;
export function definition(d) {
  if (component(d)) return { kind: "component", label: "官方组件" };
  if (album(d)) {
    const n = d === 234 ? "" : d >= 446 ? d - 445 : d <= 396 ? d - 391 : d - 423;
    return { kind: "album", key: "PhotoAlbumId" + n, type: 1100, label: "相簿" };
  }
  if (d === 346) return { key: "UserTitle", type: 0, label: "标题" };
  const n = d === 49 ? 1 : d >= 372 && d <= 375 ? d - 370 :
    d >= 398 && d <= 402 ? d - 392 : d >= 448 && d <= 453 ? d - 437 :
    d >= 410 && d <= 419 ? d - 409 : d >= 291 && d <= 296 ? d - 290 : 0;
  if (n) return { key: "UserMessage" + (n === 1 && d !== 291 ? "" : n), type: 0, label: "文字 " + n };
  if ([51,426].includes(d)) return {key:"CountDownDate",type:20,label:"倒计时日期",kind:"date"};
  if ([198,366,367,368].includes(d)) return {key:"CountUpDate",type:41,label:"起始日期",kind:"date"};
  if (d === 365) return {key:"AnyDate",type:52,label:"指定日期",kind:"date"};
  if ([236,237].includes(d)) return {type:d === 236 ? 43 : 42,label:d === 236 ? "时间样式" : "日期样式",kind:"style"};
  if ([75,76,77].includes(d)) return {key:"WorldTimeSearch1",type:8,label:"世界时间城市",kind:"city"};
}

export function assignSlot(items, item) {
  const others = items.filter(i => i !== item);
  if (others.filter(i => component(i.disp)).length >= MAX_COMPONENTS) throw Error(t("tf.limit"));
  for (let n = 1; n <= MAX_COMPONENTS; n++) {
    const id = "SubClockId_" + n;
    if (!others.some(i => i.item_id === id)) { item.item_id = id; return; }
  }
  throw Error(t("tf.limit"));
}

export function settings(config) {
  return config.AppList?.[0]?.ItemList || [];
}
export function lookup(config, item) {
  const def = definition(item.disp);
  return def && settings(config).find(s => s.ItemId === (def.key || item.item_id));
}
export function syncSettings(config, change) {
  const app = config.AppList?.[0];
  const external = Number(app?.DivoomAppType) === 33;
  if (change && config.AppList?.length && ((!app.ItemList && !external && (app.Config || app.DivoomAppType)) || config.AppList.length > 1))
    throw Error("此模板使用专用设置，无法替换其配置。请在新建表盘中添加。");
  const keys = new Set(config.ItemList.flatMap(i => {
    const def = definition(i.disp);
    return def ? [def.key || i.item_id] : [];
  }));
  const rows = settings(config).filter(s => keys.has(s.ItemId) && s.ItemId !== change?.ItemId);
  if (change) rows.push(change);
  if (!rows.length) {
    if (app?.ItemList) {
      const AppList = config.RequestUrlAddr ? [{AppID:1, DivoomAppType:33, AppName:"No Select",
        UrlInfo:config.RequestUrlAddr, UpdateTime:config.RequestTime}] : [];
      Object.assign(config,{AppList, AppNum:AppList.length});
    }
    return;
  }
  const Config = rows.map(s => "&" + s.ItemId + "=" + encodeURIComponent(s.ItemValue)).join("");
  config.AppList = [{...app, AppName:config.NameCn || config.NameEn, AppID:external ? 0 : app?.AppID || 0,
    DivoomAppType:0, ItemList:rows, Config}];
  config.AppNum = 1;
}

// Do not send the source device's APP ID when creating a copy.
export function appFields(config, remote) {
  syncSettings(config);
  const local = config.AppList?.[0], saved = remote?.AppList?.[0];
  if (!local?.ItemList) return saved?.ItemList && (config.AppNum === 0 || Number(local?.DivoomAppType) === 33) ? {AppList:[],AppNum:0} : {};
  const data = {AppName:local.AppName, DivoomAppType:0, Config:local.Config, ItemList:local.ItemList};
  if (saved && Object.keys(data).every(k => JSON.stringify(data[k]) === JSON.stringify(saved[k]))) return {};
  return {AppNum:1, AppList:[{...data,AppID:saved?.ItemList ? saved.AppID : 0}]};
}

// Use the index in the visible list, including when a device hides lyrics.
export function layerLabel(index, name) {
  return name ? `#${index} · ${name}` : `#${index}`;
}

export function problems(config, W=800, H=1280, displayName=displayLabel) {
  const issues = [];
  let count = 0;
  const slots = new Set();
  for (const [index,i] of config.ItemList.entries()) {
    const def = definition(i.disp);
    const add = (message,fix) => issues.push({
      index, message:layerLabel(index, displayName(i.disp) || i.item_id) + " · " + message, fix
    });
    if (component(i.disp)) {
      if (++count > MAX_COMPONENTS) add(t("tf.limit"));
      if (!/^SubClockId_([1-9]|1\d|20)$/.test(i.item_id)) add(t("tf.slot"));
      if (slots.has(i.item_id)) add(t("tf.slot"));
      slots.add(i.item_id);
    }
    const row = lookup(config,i);
    if (def && (!row || (def.kind && !row.ItemValue))) add(t("tf.required",{label:displayLabel(i.disp)}));
    const {x,y,w,h} = i;
    if (![x,y,w,h].every(Number.isInteger) || w <= 0 || h <= 0) {
      add(t("tf.size")); continue;
    }
    const angle = (i.angle || 0)*Math.PI/180;
    const c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle));
    const dx = (w*c+h*s-w)/2, dy = (w*s+h*c-h)/2;
    const loX=Math.ceil(dx-1e-8),loY=Math.ceil(dy-1e-8);
    const hiX=W-w-loX, hiY=H-h-loY;
    if (hiX<loX || hiY<loY) { add(t("tf.large"));continue; }
    const X=Math.max(loX,Math.min(x,hiX)), Y=Math.max(loY,Math.min(y,hiY));
    if (X!==x || Y!==y) add([
      X!==x && `X ${x} → ${X} px · ${t("tf.out")} ${Math.abs(x-X)} px (${loX}–${hiX})`,
      Y!==y && `Y ${y} → ${Y} px · ${t("tf.out")} ${Math.abs(y-Y)} px (${loY}–${hiY})`
    ].filter(Boolean).join("；"), {x:X,y:Y});
  }
  return issues;
}
