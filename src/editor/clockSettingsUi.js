import {t,getLocaleCode} from "../i18n/index.js";
import {fetchGroups,moduleClasses,offlineGroups,serverLocale,pacedApi} from "./componentCatalog.js";
import {component,album,definition,lookup,syncSettings,displayLabel} from "./clockSettings.js";
import {resolveCdnFetchUrl} from "./cdnAssets.js";
import "./clockSettings.css";

const element = (tag,text) => {
  const out = document.createElement(tag);
  if (text != null) out.textContent = text;
  if (tag === "button") out.type = "button";
  return out;
};
const previews = new Map();
const previewKey=(type,id)=>getLocaleCode()+":"+type+":"+id;
let database;
function db() {
  return database ||= new Promise((resolve,reject) => {
    const req = indexedDB.open("tf-official-catalog",1);
    req.onupgradeneeded = () => req.result.createObjectStore("categories");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function storeEntry(key, value) {
  const conn = await db();
  return new Promise((resolve,reject) => {
    const tx = conn.transaction("categories",value ? "readwrite" : "readonly");
    const table = tx.objectStore("categories");
    const op = value ? table.put(value,key) : table.get(key);
    tx.oncomplete = () => resolve(op.result);
    tx.onabort = () => reject(tx.error);
  });
}
const cdn = path => resolveCdnFetchUrl(path,{useProxy:true,origin:location.origin});
async function fetchImage(path) {
  if (!path) throw Error("缺少图片");
  const res = await fetch(cdn(path),{signal:AbortSignal.timeout(15000)});
  if (!res.ok) throw Error("图片下载失败");
  const blob = await res.blob();
  const bitmap=await createImageBitmap(blob);
  try {
    return {blob,w:bitmap.width,h:bitmap.height};
  } finally { bitmap.close(); }
}

// Window sizes from official parent ItemList slots matched by ItemId to GetClockConfig.
// Pixel galleries use the pixel layer size. The square app cover is not a window.
const fixedWindows = {
  1004:[256,314],1005:[318,318], // 187
  1008:[290,110],1009:[370,200],1010:[256,256], // 200 and 207/352/353
  1014:[239,77],1015:[243,284],1017:[234,169], // 218
  1023:[330,528],1027:[384,384],1028:[512,512],
  1030:[734,1065],1031:[800,185], // 432
  1032:[382,364],1034:[265,185], // 570, 693
  1039:[100,100],1040:[256,256],
  1052:[712,237], // 1049
  1058:[239,77],1059:[243,284],1060:[362,202],1061:[360,148],
  1062:[234,169],1063:[360,395],1064:[362,190],1065:[177,130], // 1156
  1066:[800,137],1069:[350,283], // 1181, 1217
  1077:[177,130],1078:[360,395],1079:[362,202] // 1386
};
async function download(api,id,cache,onProgress) {
  const map = new Map();
  for(let start=1; ; start+=50) {
    const r = await api(id===1100?"Channel/StoreClockGetList":"Channel/GetSubClockList",
      {StartNum:start,EndNum:start+49,
       ...(id===1100?{ClassifyId:100}:{ClockType:id})});
    if(!Array.isArray(r.ClockList)) throw Error("列表格式错误");
    const count = map.size;
    for(const row of r.ClockList) map.set(row.ClockId,row);
    if(r.ClockList.length<50) break;
    if(count === map.size) throw Error("分页未更新，请稍后重试");
  }
  if (!map.size) return null;
  const previous = new Map((await cache(id)||[]).map(row=>[row.ClockId,row]));
  const candidates = [];
  const sizes = new Map();
  const valid = (w,h)=>Number.isInteger(w) && Number.isInteger(h) && w>0 && h>0 && w<=800 && h<=1280;
  let index=0;
  for(const entry of map.values()){
    onProgress(++index,map.size);
    const {ClockId,ClockName,ClockType,Width,Height} = entry;
    const old = previous.get(ClockId);
    try {
      const dial = id===1100 ? null : await api("Device/GetClockInfoV3",{ClockId}).catch(()=>null);
      let ImagePixelId="",preview;
      for(const path of new Set([entry.ImagePixelId,dial?.AppImageUrl,dial?.DevicePreviewImageUrl,dial?.DeviceImageUrl].filter(Boolean))){
        preview=await fetchImage(path).catch(()=>null);
        if(preview){ImagePixelId=path;break;}
      }
      if(!preview && !old && !dial?.ItemList?.length) continue;
      const row = {ClockId,ClockName,ClockType,ImagePixelId:ImagePixelId||old?.ImagePixelId||"",blob:preview?.blob||old?.blob};
      if(id!==1100){
        const path=dial?.DeviceImageUrl?.trim();
        if (dial) {
          row.transparent = !path;
          if (!path) row.layers = Array.isArray(dial.ItemList) ? dial.ItemList : [];
        } else if (old) {
          row.transparent = old.transparent;
          row.layers = old.layers;
        }
        const native=path && (path===ImagePixelId ? preview : await fetchImage(path).catch(()=>null));
        if(fixedWindows[id]) [row.w,row.h]=fixedWindows[id];
        else if(valid(Width,Height)) Object.assign(row,{w:Width,h:Height});
        else if(native && valid(native.w,native.h)) Object.assign(row,{w:native.w,h:native.h});
        else if(old && valid(old.w,old.h)) Object.assign(row,{w:old.w,h:old.h});
        if(row.w) sizes.set(row.w+"x"+row.h,{w:row.w,h:row.h});
      }
      candidates.push(row);
    } catch (error) {
      console.warn("Subclock",ClockId,error);
      if(old) candidates.push(old);
    }
  }
  // Square app thumbnails do not represent the fixed device window.
  if(sizes.size===1) {
    const size=sizes.values().next().value;
    for(const row of candidates) if(!row.w) Object.assign(row,size);
  }
  const rows=candidates.filter(row=>id===1100 || valid(row.w,row.h));
  if(!rows.length) throw Error(id===1100?"未获取到相簿，保留原缓存":"未获取到组件，保留原缓存");
  await cache(id,rows);
  for (const row of rows) previews.delete(previewKey(id,row.ClockId));
  return map.size-rows.length;
}
function describe(name) {
  if (getLocaleCode()!=="zh-CN") return t("tf.tip");
  for(const [pattern,tip] of [
    [/股|汇率|货币/,"选择后可在手机端配置关注的行情。"],
    [/天气/,"显示天气数据，请在设备端确认城市。"],
    [/新闻|RSS/i,"显示新闻摘要，联网后刷新。"],
    [/日历/,"随设备日期自动切换。"],
    [/文本/,"显示可在手机端设置的文字。"]
  ]) if(pattern.test(name)) return tip;
  return t("tf.tip");
}

function renderLayers(ctx,item,entry,drawLayer) {
  ctx.save();
  try {
    ctx.translate(item.x,item.y);
    ctx.beginPath();
    ctx.rect(0,0,item.w,item.h);
    ctx.clip();
    for(const layer of entry.layers) drawLayer(ctx,layer);
  } finally {ctx.restore();}
}

function canRenderWindow(entry,item,drawLayer,canDraw) {
  if(!entry?.transparent || !entry.layers?.length || !entry.layers.every(canDraw)) return false;
  // Check once at the real window size. A supported font or layer can still paint no pixels.
  const test=document.createElement("canvas");
  test.width=item.w;
  test.height=item.h;
  const ctx=test.getContext("2d",{willReadFrequently:true});
  renderLayers(ctx,{...item,x:0,y:0},entry,drawLayer);
  const pixels=ctx.getImageData(0,0,test.width,test.height).data;
  for(let i=3;i<pixels.length;i+=4) if(pixels[i]) return true;
  return false;
}

export function preview(ctx,item,row,refresh,drawLayer,canDraw=()=>true) {
  if(!row?.ItemValue || (row.ItemType!==1100 && !component(item.disp))) return false;
  const key=previewKey(row.ItemType,row.ItemValue);
  if(!previews.has(key)){
    const pending={loading:true};
    previews.set(key,pending);
    storeEntry("v2:"+getLocaleCode()+":"+row.ItemType)
      .then(list=>list?.find(i=>String(i.ClockId)===String(row.ItemValue)))
      .catch(()=>null).then(entry=>{
        if(previews.get(key)!==pending) return;
        previews.set(key,{entry});
        refresh();
      });
  }
  const state=previews.get(key);
  if(state.loading) return true;
  const {entry}=state;
  try {
    if(state.direct===undefined) state.direct=canRenderWindow(entry,item,drawLayer,canDraw);
    if(state.direct){
      renderLayers(ctx,item,entry,drawLayer);
      return true;
    }
  } catch {
    state.direct=false;
  }
  // One fallback for every catalog item, whether selected now or restored from storage.
  if(!state.cover){
    const path=entry?.ImagePixelId || row.ItemName;
    if(!entry?.blob && !path) return false;
    const cover=state.cover=new Image();
    const local=entry?.blob && URL.createObjectURL(entry.blob);
    cover.onload=cover.onerror=()=>{
      if(local) URL.revokeObjectURL(local);
      if(!cover.naturalWidth && local && path && cover.src===local){
        cover.src=cdn(path);
        return;
      }
      refresh();
    };
    cover.src=local || cdn(path);
  }
  if(!state.cover.naturalWidth) return !state.cover.complete;
  ctx.drawImage(state.cover,item.x,item.y,item.w,item.h);
  return true;
}

// Empty in both 50- and 90-item queries on 2026-12-15. Refresh all rechecks every ID.
const initialEmpty = [
  1007,1033,1037,1042,1043,1044,1086,1087,1088,1089,1090,1091,1092,1093,
  1094,1095,1096,1097,1098,1099,1101,1102,1103,1104,1105,1106,1107,1108,
  1109,1110,1112,1113,1114,1115,1116,1117,1118,1123
];
const groupRequests = new Map();
async function catalog(deviceId,request,refresh=false) {
  const key="modules:"+deviceId;
  if (refresh) groupRequests.delete(key);
  if (!groupRequests.has(key)) {
    const task=fetchGroups(request).then(async groups=>{
      await storeEntry(key,groups).catch(()=>{});
      return groups;
    }).catch(async error=>{
      groupRequests.delete(key);
      if (refresh) throw error;
      return await storeEntry(key).catch(()=>null) || offlineGroups;
    });
    groupRequests.set(key,task);
  }
  return groupRequests.get(key);
}
const limited = pacedApi((cmd,{request,...args})=>request(cmd,args));
export function mountSettings({root,config,item,api:send,deviceId,changed}) {
  const locale = getLocaleCode();
  const context = serverLocale(locale);
  const request = (cmd,args)=>send(cmd,{...args,DeviceId:deviceId});
  const api = (cmd,args)=>limited(cmd,{...args,...context,request});
  const cache = (key,value)=>storeEntry("v2:"+locale+":"+key,value);
  const errorText = e=>locale==="zh-CN" ? e.message : t("tf.failed");
  const def = definition(item.disp);
  if (!def) return;
  const panel = element("div");
  panel.className = "tf-settings full";
  root.append(panel);
  const old = lookup(config,item);
  const status = element("small");
  const submit = fields => {
    try {
      syncSettings(config,{ItemId:def.key||item.item_id,ItemName:displayLabel(item.disp),ItemType:def.type,...fields});
      changed();
    } catch(e) {status.textContent = errorText(e);}
  };
  if(!component(item.disp) && !album(item.disp)) {
    const label = element("input");
    label.value = old?.ItemName || displayLabel(item.disp);
    const input = element(def.type === 0?"textarea":"input");
    input.value = old?.ItemValue || "";
    if(def.kind==="date"){
      input.type="date";
      if(old?.ItemValue) input.value=new Date(Number(old.ItemValue)*1000).toISOString().slice(0,10);
    } else if(def.kind==="style") input.type="number";
    const apply=()=>submit({ItemName:label.value.trim()||displayLabel(item.disp),
      ItemValue:def.kind==="date" && input.value ? String(Date.parse(input.value)/1000) : input.value});
    input.onchange=label.onchange=apply;
    const save = element("button",t("tf.apply"));
    save.onclick=apply;
    panel.append(element("strong",t("tf.name")),label,
      element("small",def.kind==="city"?t("tf.city"):def.kind==="style"?t("tf.style"):t("tf.default")+" · "+displayLabel(item.disp)),input,save,status);
    return;
  }
  const isAlbum = album(item.disp);
  const picker = element("select");
  const cards = element("div");
  cards.className="tf-cards";
  const update = element("button",t("tf.refresh"));
  const all = element("button",t("tf.all"));
  all.hidden = isAlbum;
  const buttons = element("div"); buttons.append(update,all);
  panel.append(element("strong",isAlbum?t("disp.cat.album"):"DIVOOM "+t("tf.components")+" · "+config.ItemList.filter(i=>component(i.disp)).length+"/20"),
    picker,buttons,status,cards);
  if (isAlbum) update.textContent=t("tf.refreshAlbum");
  if (!isAlbum && root.querySelector(".disp-picker-row")) {
    const row = root.querySelector(".disp-picker-row");
    row.querySelector(".disp-picker-item").hidden = true;
    picker.className = "tf-component-category";
    picker.setAttribute("aria-label",t("tf.category"));
    picker.add(new Option(t("tf.loading"),""));
    row.append(picker);
  }
  if(old) panel.prepend(element("small",t("tf.current")+" · "+old.ItemValueName));
  const emptyKey="empty-modules:"+deviceId+":"+locale;
  let hidden=new Set();
  const options = (groups,selected) => {
    const classes=groups.filter(c=>!hidden.has(c.ClassifyId));
    picker.replaceChildren();
    for(const c of classes) picker.add(new Option(c.label||String(c.ClassifyId),c.ClassifyId));
    if(classes.some(c=>c.ClassifyId===selected)) picker.value=String(selected);
  };
  const display = async () => {
    const id=Number(picker.value);
    const rows=await cache(id);
    if(id!==Number(picker.value))return;
    cards.replaceChildren();
    status.textContent=rows?.length?t("tf.preview")+" · "+rows.length:t("tf.failed");
    for(const row of rows||[]){
      const button=element("button");
      const image=element("img");
      if(row.blob){
        const url=URL.createObjectURL(row.blob);
        image.onload=image.onerror=()=>URL.revokeObjectURL(url);
        image.src=url;image.alt="";
      } else image.hidden=true;
      button.classList.toggle("chosen",old?.ItemType===id && old.ItemValue===String(row.ClockId));
      button.append(image,element("b",row.ClockName),element("small",isAlbum?t("tf.selectAlbum"):row.w+" × "+row.h+" · "+describe(row.ClockName)));
      button.onclick=()=>{
        previews.set(previewKey(id,row.ClockId),{entry:row});
        if(!isAlbum) Object.assign(item,{w:row.w,h:row.h,angle:0});
        submit({ItemType:id,ItemName:row.ImagePixelId,ItemValue:String(row.ClockId),
          ItemValueName:row.ClockName,ItemValueS:[String(row.ClockType??0)]});
      };
      cards.append(button);
    }
  };
  let classes = [];
  const run = async refreshAll => {
    update.disabled=all.disabled=picker.disabled=true;
    const current=Number(picker.value)||Number(old?.ItemType);
    status.textContent=t("tf.loading");
    try {
      if(refreshAll && !isAlbum) {
        classes=moduleClasses(await catalog(deviceId,request,true),locale);
        options(classes,current);
      }
      let empty=false;
      const failures=[];
      const selected=Number(picker.value);
      const queue=classes.filter(c=>refreshAll || c.ClassifyId===selected)
        .sort((a,b)=>Number(b.ClassifyId===selected)-Number(a.ClassifyId===selected));
      for(const [index,c] of queue.entries()){
        status.textContent=t("tf.loading")+" "+(index+1)+"/"+queue.length+" "+c.label;
        try {
          const missing=await download(api,c.ClassifyId,cache,(n,total)=>{
            status.textContent=t("tf.loading")+" "+c.label+" "+n+"/"+total;
          });
          if(!isAlbum && hidden.has(c.ClassifyId)!==(missing===null)){
            if(missing===null) hidden.add(c.ClassifyId);
            else hidden.delete(c.ClassifyId);
            await storeEntry(emptyKey,[...hidden]).catch(()=>{});
            options(classes,current);
          }
          if(missing===null && c.ClassifyId===selected) empty=true;
          if(missing) failures.push(c.label+" · "+t("tf.failed")+" × "+missing);
          if(refreshAll && c.ClassifyId===selected && !empty) await display();
        } catch(e){ failures.push(c.label+" · "+errorText(e)); }
      }
      if(!isAlbum && !refreshAll && empty && picker.value) return await showCategory();
      if(picker.value) await display();
      else cards.replaceChildren();
      if(!picker.value || (isAlbum && empty)) status.textContent=t("tf.empty");
      if(failures.length)status.textContent=failures.join(" / ");
    } catch(e){status.textContent=errorText(e);}
    finally {all.disabled=false;update.disabled=picker.disabled=!picker.value;}
  };
  all.onclick=()=>run(true);
  update.onclick=()=>run(false);
  const showCategory = async () => {
    cards.replaceChildren();
    if(!picker.value){
      status.textContent=t("tf.empty");
      update.disabled=picker.disabled=true;
      return;
    }
    const id = Number(picker.value);
    const rows = await cache(id);
    if (Number(picker.value) !== id) return;
    if (!rows?.length || (!isAlbum && rows.some(r=>r.transparent===undefined || (fixedWindows[id] && (r.w!==fixedWindows[id][0] || r.h!==fixedWindows[id][1]))))) return run(false);
    await display();
  };
  picker.onchange=()=>showCategory().catch(e=>status.textContent=errorText(e));
  (async()=>{
    if(!isAlbum) hidden=new Set(await storeEntry(emptyKey).catch(()=>null) ?? initialEmpty);
    classes=isAlbum?[{ClassifyId:1100,label:t("disp.cat.album")}]:moduleClasses(await catalog(deviceId,request),locale);
    if (!panel.isConnected) return;
    options(classes,Number(old?.ItemType));
    await showCategory();
  })().catch(e=>status.textContent=errorText(e));
}

export function showIssues(root,items,issues,focus) {
  root.replaceChildren();
  for(const issue of issues){
    const row=element("div");
    const locate=element("button",issue.message);
    locate.onclick=()=>focus(issue.index,false);
    row.append(locate);
    if(issue.fix){
      const fix=element("button",t("tf.move"));
      fix.onclick=()=>{Object.assign(items[issue.index],issue.fix);focus(issue.index,true);};
      row.append(fix);
    }
    root.append(row);
  }
}
