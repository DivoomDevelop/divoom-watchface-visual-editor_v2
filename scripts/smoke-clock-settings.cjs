// Run with electron scripts/smoke-clock-settings.cjs. By default all services are mocked.
// Optional TF_READ_ADB=1 exercises readback of a local fixture over adb forward tcp:19000 tcp:9000.
const {app,BrowserWindow}=require("electron");
const fs=require("node:fs"), os=require("node:os"), path=require("node:path");
app.setPath("userData",fs.mkdtempSync(path.join(os.tmpdir(),"tf-ui-")));
app.disableHardwareAcceleration();
app.whenReady().then(async()=>{
  const {createServer}=await import("vite");
  const server=await createServer({optimizeDeps:{entries:["index.html"]},server:{host:"127.0.0.1",port:0,open:false}});
  const adb=process.env.TF_READ_ADB==="1";
  if(adb){
    server.middlewares.stack.unshift({route:"/qa-read",handle:async(req,res)=>{
      try {
        const get=async Command=>(await fetch("http://127.0.0.1:19000/divoom_api",{method:"POST",
          headers:{"Content-Type":"application/json"},body:JSON.stringify({Command,ClockId:60002,DeviceType:"Frame",ReturnCode:0})})).json();
        const face=await get("Device/GetLocalClockInfo");
        if(face.NameCn!=="TF-Local-QA")throw Error("missing QA fixture");
        res.setHeader("Content-Type","application/json");
        res.end(JSON.stringify(face));
      }catch{res.writeHead(400).end()}
    }});
  }
  await server.listen();
  const origin="http://127.0.0.1:"+server.httpServer.address().port;
  const win=new BrowserWindow({show:false,width:1440,height:1000,webPreferences:{backgroundThrottling:false}});
  const web=win.webContents;
  web.session.webRequest.onBeforeRequest({urls:["http://*/*","https://*/*"]},(d,cb)=>cb({cancel:!d.url.startsWith(origin+"/")||d.url.includes("/divoom-")}));
  web.on("console-message",e=>{if(/Uncaught|init failed/.test(e.message))console.error(e.message)});
  async function check(adb){
    const q=s=>document.querySelector(s);
    async function wait(fn,label){
      for(let i=0;i<150;i++){if(fn())return;await new Promise(r=>setTimeout(r,80));}
      throw Error("timeout "+label+" "+(q(".tf-settings")?.textContent||""));
    }
    function set(s,v,evt="change"){const el=q(s);el.value=v;el.dispatchEvent(new Event(evt,{bubbles:true}));}
    await wait(()=>q("#local-watchface-list .local-watch-row-main"),"startup");
    localStorage.setItem("divoom_lan_selected_device_id","123456");
    const real=window.fetch;
    let notice="";
    window.alert=message=>{ notice=String(message); };
    let deviceFonts=[{id:126,type:1,name:"Tahoma"}];
    window.fetch=async(url,opt)=>{
      const u=String(url);
      if(u.endsWith("/divoom_api")){
        const cmd=JSON.parse(opt.body).Command;
        if(!adb && cmd==="Device/GetLocalClockInfo")return Response.json({ReturnCode:0,ClockId:60000,NameCn:"Slot QA",ItemList:[{Type:1}]});
        if(cmd==="Device/GetLocalFontList")return Response.json({ReturnCode:0,FontList:deviceFonts});
        if(cmd==="Device/GetLanCapabilities")return Response.json({ReturnCode:0,SupportsLocalOnlyClock:true,SupportsClockAppConfig:true});
      }
      if(u.includes("ReturnSameLANDevice")) return Response.json({DeviceList:[511,500,"510",512].map((Hardware,i)=>
        ({Hardware,DeviceId:123456+i,DeviceName:"QA "+Hardware,DevicePrivateIP:"127.0.0.1"}))});
      if(adb && u.endsWith("/divoom_api") && JSON.parse(opt.body).Command==="Device/GetLocalClockInfo")return real("/qa-read");
      if(u.includes("/divoom-cdn-proxy")){
        const c=document.createElement("canvas");c.width=160;c.height=270;
        return new Response(await new Promise(r=>c.toBlob(r)));
      }
      if(u.includes("/divoom-china-")){
        const body=JSON.parse(opt.body);
        const command=body.Command||u.split("/").slice(-2).join("/");
        if(command==="Channel/GetAppModuleListForDevice" && Object.keys(body).join()!=="DeviceId")throw Error("unexpected module parameters");
        const data={
          "Channel/GetDeviceClockInfo":{ClockList:[{ClockId:60012,Name:"Cloud QA",ItemList:[{Type:1}]}]},
          "Channel/GetAppModuleListForDevice":{GroupList:[{ID:1000,Name:"Sci-Fi大框"}]},
          "Channel/StoreClockGetList":{ClockList:[{ClockId:890,ClockName:"旅行",ImagePixelId:"group1/album.webp"}]},
          "Channel/GetSubClockList":{ClockList:[{ClockId:188,ClockType:0,ClockName:"美股",ImagePixelId:"group1/preview.webp"}]},
          "Device/GetClockInfoV3":{DeviceImageUrl:"group1/bg.webp"}
        };
        return Response.json({ReturnCode:0,...data[command]});
      }
      return real(url,opt);
    };
    q("#btn-new-watchface").click();
    await wait(()=>q("#local-save-named-dialog").open,"dialog");
    q("#local-save-named-input").value="Local settings QA";q("#local-save-named-submit").click();
    await wait(()=>q(".disp-picker-category")&&!q("#local-save-named-dialog").open,"new design");
    const choose=d=>{set(".disp-picker-category",d===234?"disp.cat.album":"disp.cat.text");set(".disp-picker-item",String(d))};
    const labels=Array.from(q(".disp-picker-category").options,o=>o.textContent);
    if(!["文字","相簿","组件"].every(s=>labels.includes(s))||labels.some(s=>s.includes("APP 设置")))throw Error("category labels");
    set(".disp-picker-category","tf.components");
    await wait(()=>q(".disp-picker-row .tf-component-category")?.selectedOptions[0]?.textContent==="Sci-Fi大框" && q(".tf-cards button"),"automatic component list");
    if(q(".disp-picker-item").getClientRects().length || !q(".tf-component-category").getClientRects().length) throw Error("wrong picker visible");
    set("#select-lang","DIVOOM_LVGL_MENU_LANG_JP");
    await wait(()=>q(".tf-component-category")?.selectedOptions[0]?.textContent==="Sci-Fi · 大型フレーム" && q(".tf-cards button"),"Japanese category");
    set("#select-lang","DIVOOM_LVGL_MENU_LANG_SC");
    await wait(()=>q(".tf-component-category")?.selectedOptions[0]?.textContent==="Sci-Fi大框" && q(".tf-cards button"),"Chinese category");
    [...document.querySelectorAll(".tf-settings button")].find(b=>b.textContent==="更新全部组件").click();
    await wait(()=>{
      if(q(".tf-cards button") && !q(".tf-component-category").disabled)return true;
      if(q(".tf-settings small")?.textContent.includes("尚无本地数据")){
        [...document.querySelectorAll(".tf-settings button")].find(b=>b.textContent==="更新当前分类")?.click();
      }
      return false;
    },"cache");
    q(".tf-cards button").click();
    await wait(()=>q(".tf-cards .chosen"),"select");
    const width=q('input[data-key="w"]');
    if(!width?.disabled||width.value!=="160")throw Error("component width");
    set('input[data-key="x"]',"700","input");
    const warning=q(".tf-errors").textContent;
    if(!warning.includes("#0 · ") || !warning.includes("X 700 → 640 px")) throw Error("missing correction "+warning);
    q(".tf-errors button:last-child").click();
    if(q('input[data-key="x"]').value!=="640")throw Error("fix");
    q("#btn-add-item").click();choose(234);
    await wait(()=>q(".tf-cards button")?.textContent.includes("旅行"),"album");
    q(".tf-cards button").click();
    await wait(()=>q(".tf-cards .chosen"),"album selection");
    q("#btn-add-item").click();choose(49);
    set(".tf-settings textarea","Hello & 时间");
    const read=()=>JSON.parse(localStorage.getItem("divoom_local_watchfaces_v1")||"[]").find(r=>r.name==="Local settings QA")?.config;
    await wait(()=>read()?.AppList?.[0]?.ItemList?.length===3 && read().AppList[0].Config.includes("PhotoAlbumId=890"),"persistence");
    const cfg=read();
    if(cfg.AppNum!==1||!cfg.AppList[0].Config.includes("SubClockId_1=188"))throw Error("bad APP payload");
    if(!adb){
      q("#btn-add-item").click();
      set(".disp-picker-category","disp.cat.audio");
      set(".disp-picker-item","220");
      q("#btn-dup-item").click();
      const checkLyrics=(supported)=>{
        set(".disp-picker-category","disp.cat.audio");
        if(!!q('.disp-picker-item option[value="220"]')!==supported ||
           !q('.disp-picker-item option[value="219"]') || !q('.disp-picker-item option[value="98"]') ||
           q("#item-list").children.length!==(supported?5:3)) throw Error("lyrics visibility "+q("#select-lan-device").value);
      };
      checkLyrics(true);
      q("#btn-refresh-lan-devices").click();
      await wait(()=>q('#select-lan-device option[value="123456"]'),"font device");
      checkLyrics(false);
      for(const id of ["123457","123458","","123459","123457"]){
        set("#select-lan-device",id);
        const supported=!id || id==="123457";
        await wait(()=>q("#item-list").children.length===(supported?5:3),"refresh list "+id);
        checkLyrics(supported);
      }
      q("#item-list li:last-child").click();
      q("#btn-del-item").click();
      q("#btn-del-item").click();
      set("#select-lan-device","123456");
      const titles=()=>Array.from(document.querySelectorAll("#local-watchface-list .template-id"),e=>e.textContent);
      await wait(()=>titles().includes("Cloud QA") && titles().includes("Slot QA"),"device designs");
      set("#select-lan-device","");
      await wait(()=>!titles().includes("Cloud QA"),"refresh designs");
      set("#select-lan-device","123456");
      await wait(()=>titles().filter(n=>n==="Cloud QA").length===1 && read()?.AppNum===1,"reselect");
      await wait(()=>q('select[data-key="font"] option[value="126"]'),"valid font");
      set('select[data-key="font"]',"126");
      deviceFonts=[{id:6,type:1,name:"QA Font"}];
      set('select[aria-label="本机调试"]',"write");
      await wait(()=>notice || document.body.textContent.includes("不在设备字体列表中"),"font check");
      if(notice && !notice.includes("不在设备字体列表中"))throw Error(notice);
      if(!q('select[data-key="font"] option[value="126"]')?.disabled)throw Error("unsupported font enabled");
    }
    if(adb){
      q("#btn-refresh-lan-devices").click();
      await wait(()=>q('#select-lan-device option[value="123456"]'),"device discovery");
      set("#select-lan-device","123456");
      window.prompt=()=>"60002";
      set('select[aria-label="本机调试"]',"read");
      const loaded=()=>JSON.parse(localStorage.getItem("divoom_local_watchfaces_v1")||"[]").find(r=>r.name==="TF-Local-QA")?.config;
      await wait(()=>loaded()?.ItemList?.length===6,"read from device");
      if(loaded().AppList[0].ItemList.length!==6 || loaded().AppNum!==1)throw Error("device settings");
      await wait(()=>q(".tf-settings textarea")?.value==="本地测试","loaded text");
    }
    return "PASS · selection, fixed size, boundary correction, text and one APP"+(adb?" · ADB readback":"");
  }
  try{
    await win.loadURL(origin);
    console.log(await web.executeJavaScript("("+check.toString()+")("+adb+")"));
  }catch(e){console.error(e);process.exitCode=1;}
  finally{const code=process.exitCode||0;win.destroy();await server.close();app.exit(code);}
}).catch(e=>{console.error(e);app.exit(1)});
