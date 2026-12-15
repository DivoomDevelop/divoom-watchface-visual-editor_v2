// Replay captured read-only catalog data with real CDN bytes in isolated Electron.
const {app,BrowserWindow}=require("electron");
const fs=require("node:fs"), os=require("node:os"), path=require("node:path");
const {createHash}=require("node:crypto");
const root=path.resolve(process.argv[2]);
app.setPath("userData",fs.mkdtempSync(path.join(os.tmpdir(),"tf-replay-")));
app.disableHardwareAcceleration();
app.on("window-all-closed",()=>{});
app.whenReady().then(async()=>{
  const {createServer}=await import("vite");
  const server=await createServer({plugins:[{name:"local-replay",transform(code,id){
    if(id.endsWith("/editor/app.js"))return code.replace("  function canPreviewLayer(layer)", "  window.testLayers={drawComponentLayer,canPreviewLayer}; function canPreviewLayer(layer)");
    if(id.endsWith("/clockSettingsUi.js"))return code+"\\nexport function resetPreview(){previews.clear()}".replace("\\n","\n");
    if(id.endsWith("/componentCatalog.js"))return code.replace("when+650","when+0");
  }}],server:{host:"127.0.0.1",port:0,open:false}});
  const read=f=>JSON.parse(fs.readFileSync(path.join(root,f)));
  const groups=fs.readdirSync(root).filter(n=>/^\d+\.json$/.test(n)).map(read);
  const items=Object.fromEntries(groups.flatMap(g=>g.rows.map(r=>[r.ClockId,read("info/"+r.ClockId+".json")])));
  server.middlewares.stack.unshift({route:"",handle(req,res,next){
    if(req.url==="/fixture"){res.setHeader("Content-Type","text/html");return res.end("<!doctype html><body></body>");}
    if(!req.url.startsWith("/divoom-cdn-proxy/"))return next();
    const key=createHash("md5").update(req.url.slice("/divoom-cdn-proxy/".length)).digest("hex");
    const file=path.join(root,"img",key);
    if(!fs.existsSync(file))return res.writeHead(404).end();
    res.setHeader("Content-Type","image/"+(req.url.endsWith(".jpg")?"jpeg":"webp"));
    res.end(fs.readFileSync(file));
  }});
  await server.listen();
  const win=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false}});
  async function check(groups,items){
    const {mountSettings,preview,resetPreview}=await import("/src/editor/clockSettingsUi.js");
    const {setLanguage}=await import("/src/i18n/index.js");
    setLanguage("DIVOOM_LVGL_MENU_LANG_SC",false);
    const item={disp:261,item_id:"SubClockId_1",x:0,y:0};
    const config={ItemList:[item]};
    const root=document.createElement("section");
    document.body.append(root);
    for(let i=0;i<500&&!window.testLayers;i++)await new Promise(r=>setTimeout(r,20));
    const {drawComponentLayer,canPreviewLayer}=window.testLayers;
    const canvas=document.createElement("canvas");
    const ctx=canvas.getContext("2d",{willReadFrequently:true});
    const draw=ctx.drawImage.bind(ctx),text=ctx.fillText.bind(ctx);
    let mode;
    ctx.drawImage=(img,x,y,w,h,...rest)=>{
      if(x===item.x&&y===item.y&&w===item.w&&h===item.h) mode="cover";
      draw(img,x,y,w,h,...rest);
    };
    ctx.fillText=(value,...args)=>{
      if(/^DISP_/.test(value))mode="identifier";
      text(value,...args);
    };
    async function inspect(row){
      canvas.width=item.w;canvas.height=item.h;
      mode="layers";
      for(let i=0;i<5;i++){
        let ready;
        const wait=new Promise(resolve=>ready=resolve);
        if(!preview(ctx,item,row,ready,drawComponentLayer,canPreviewLayer))return "missing";
        const data=ctx.getImageData(0,0,item.w,item.h).data;
        for(let n=3;n<data.length;n+=4) if(data[n])return mode;
        if(!await Promise.race([wait.then(()=>true),new Promise(r=>setTimeout(()=>r(false),1500))]))return "blank";
      }
      return "timeout";
    }
    const api=async(cmd,p)=>{
      if(cmd==="Channel/GetAppModuleListForDevice")return {GroupList:groups};
      if(cmd==="Channel/GetSubClockList")return {ClockList:groups.find(g=>g.ID===p.ClockType).rows.slice(p.StartNum-1,p.EndNum)};
      if(cmd==="Device/GetClockInfoV3")return items[p.ClockId];
      throw Error(cmd);
    };
    const delay=window.setTimeout.bind(window);
    mountSettings({root,config,item,api,deviceId:1,changed:()=>{}});
    const picker=root.querySelector("select"),results=[];
    for(let i=0;i<500 && !picker.options.length;i++)await new Promise(r=>delay(r,10));
    const visible=Array.from(picker.options,o=>Number(o.value));
    const expected=groups.filter(g=>g.rows.length);
    if(visible.length!==expected.length || expected.some(g=>!visible.includes(g.ID)))throw Error("category filtering failed");
    for(const g of expected){
      if(g.ID%10===0)console.log("checking",g.ID);
      if(results.length){picker.value=g.ID;picker.dispatchEvent(new Event("change"));}
      await new Promise(r=>delay(r,50));
      for(let n=0;n<1000;n++){
        if(Number(picker.value)===g.ID&&!picker.disabled&&root.querySelector("small").textContent.includes("#"+g.ID))break;
        if(!picker.disabled&&Number(picker.value)===g.ID&&root.querySelector(".tf-cards button"))break;
        if(!picker.disabled&&n>80){console.log("no card",g.ID,root.querySelector("small").textContent);break;}
        await new Promise(r=>delay(r,10));
      }
      const buttons=[...root.querySelectorAll(".tf-cards button")];
      let selected=0,images=0;
      const sizes=new Set(),checks=[];
      for(const b of buttons){
        const img=b.querySelector("img");
        if(img.src){try{if(!img.complete)await img.decode();if(img.naturalWidth)images++;}catch(e){console.log("decode",g.ID,e.message);}}
        b.click();
        const s=config.AppList?.[0]?.ItemList?.[0];
        const src=g.rows.find(r=>String(r.ClockId)===s?.ItemValue);
        if(src&&s.ItemType===g.ID&&s.ItemValueS[0]===String(src.ClockType)&&item.w>0&&item.h>0)selected++;
        const clicked=await inspect(s);
        resetPreview();
        const restored=await inspect(structuredClone(s));
        resetPreview();
        checks.push({clock:src.ClockId,name:src.ClockName,clicked,restored,w:item.w,h:item.h});
        sizes.add(item.w+"x"+item.h);
      }
      results.push({id:g.ID,name:g.Name,count:g.rows.length,cards:buttons.length,selected,images,checks,sizes:[...sizes],status:root.querySelector("small").textContent});
    }
    // Simulate the last group becoming empty and a previously empty group gaining content.
    const empty=groups.find(g=>!g.rows.length);
    const last=expected.at(-1);
    if(empty && last){
      groups=[{...last,rows:[]},{...empty,rows:last.rows.slice(0,1)}];
      root.querySelectorAll(".tf-settings button")[1].click();
      for(let n=0;n<1000&&picker.disabled;n++)await new Promise(r=>delay(r,10));
      if(picker.options.length!==1 || Number(picker.value)!==empty.ID || root.querySelectorAll(".tf-cards button").length!==1)
        throw Error("refresh did not update category visibility");
      console.log("refresh restored",empty.ID,"and hid",last.ID);
    }
    return results;
  }
  try{
    win.webContents.on("console-message",e=>console.log(e.message.slice(0,120)));
    const origin="http://127.0.0.1:"+server.httpServer.address().port;
    win.webContents.session.webRequest.onBeforeRequest({urls:["http://*/*","https://*/*"]},(d,cb)=>cb({cancel:!d.url.startsWith(origin+"/")||d.url.includes("/divoom-china-")}));
    await win.loadURL(origin);
    const result=await win.webContents.executeJavaScript("("+check.toString()+")("+JSON.stringify(groups)+","+JSON.stringify(items)+").catch(e=>{throw Error(String(e))})");
    const bad=result.filter(r=>r.count!==r.selected||r.count!==r.cards);
    const checks=result.flatMap(r=>r.checks);
    const failed=checks.filter(c=>c.clicked!==c.restored || !["cover","layers"].includes(c.clicked));
    console.log(result.length,checks.length,"covers",checks.filter(c=>c.clicked==="cover").length,"failures",failed.length,failed.slice(0,5));
    fs.writeFileSync(path.join(root,"result-"+Date.now()+".json"),JSON.stringify(result,null,2),{flag:"wx"});
    if(bad.length||failed.length)throw Error("missing subclocks");
  }finally{win.destroy();await server.close();}
}).then(()=>app.exit(0)).catch(e=>{console.error(e);app.exit(1)});
