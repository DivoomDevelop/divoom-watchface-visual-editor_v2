// Read-only live catalog check, isolated from the editor profile.
const {app,BrowserWindow}=require("electron");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
app.setPath("userData",fs.mkdtempSync(path.join(os.tmpdir(),"tf-live-")));
app.disableHardwareAcceleration();
app.whenReady().then(async()=>{
  const {createServer}=await import("vite");
  const server=await createServer({server:{host:"127.0.0.1",port:0,open:false}});
  await server.listen();
  const origin="http://127.0.0.1:"+server.httpServer.address().port;
  const win=new BrowserWindow({show:false,width:1440,height:1000,webPreferences:{backgroundThrottling:false}});
  const web=win.webContents;
  web.session.webRequest.onBeforeRequest({urls:["http://*/*","https://*/*"]},(d,cb)=>{
    const u=new URL(d.url);
    cb({cancel:u.origin!==origin || (u.pathname.startsWith("/divoom-") &&
      !/^\/divoom-(cdn-proxy\/|china-review-api\/(Channel\/Get(AppModuleListForDevice|SubClockList)|Device\/GetClockInfoV3)$)/.test(u.pathname))});
  });
  async function check(id) {
    const q=s=>document.querySelector(s);
    async function wait(fn,label){
      for(let i=0;i<600;i++){if(fn())return;await new Promise(r=>setTimeout(r,100));}
      throw Error(label+" "+q(".tf-settings")?.textContent?.slice(0,140));
    }
    function set(s,v){const el=q(s);el.value=v;el.dispatchEvent(new Event("change",{bubbles:true}));}
    await wait(()=>q("#local-watchface-list .local-watch-row-main"),"startup");
    localStorage.setItem("divoom_lan_selected_device_id",id);
    q("#btn-new-watchface").click();
    await wait(()=>q("#local-save-named-dialog").open,"dialog");
    q("#local-save-named-input").value="Live QA";q("#local-save-named-submit").click();
    await wait(()=>q(".disp-picker-category")&&!q("#local-save-named-dialog").open,"design");
    set(".disp-picker-category","tf.components");
    const selector=".tf-component-category";
    await wait(()=>q(selector)?.options.length>1&&!q(selector).disabled&&q(".tf-cards button"),"initial");
    const groups=q(selector).options.length;
    const buttons=()=>Array.from(document.querySelectorAll(".tf-cards button"));
    set(selector,"1009");
    await wait(()=>buttons().length===3 && buttons().every(b=>b.querySelector("img").naturalWidth>0) && !q(selector).disabled,"Win95 calendar");
    const calendar=buttons().find(b=>b.querySelector("b").textContent==="日历");
    const canvas=q("#watchface-canvas");
    const context=canvas.getContext("2d");
    const draw=context.drawImage,fill=context.fillText;
    let fallback=false,identifier=false;
    context.drawImage=function(image,x,y,w,h,...rest){
      if(w===370 && h===200 && image.naturalWidth===calendar.querySelector("img").naturalWidth) fallback=true;
      return draw.call(this,image,x,y,w,h,...rest);
    };
    context.fillText=function(text,...args){
      if(String(text).includes("DISP_345"))identifier=true;
      return fill.call(this,text,...args);
    };
    calendar.click();
    await wait(()=>fallback&&q(".tf-cards .chosen"),"calendar image");
    context.drawImage=draw;
    context.fillText=fill;
    if(identifier)throw Error("DISP_345 placeholder");
    set(selector,"1010");
    await wait(()=>buttons().length===3 && buttons().every(b=>b.querySelector("img").naturalWidth>0) && !q(selector).disabled,"Win95");
    const pixelNames=buttons().map(b=>b.querySelector("b").textContent);
    buttons()[0].click();
    await wait(()=>q(".tf-cards .chosen") && q('input[data-key="w"]').value==="256" && q('input[data-key="h"]').value==="256","pixel size");
    set(selector,"1072");
    await wait(()=>buttons().length===21&&buttons().every(b=>b.querySelector("img").naturalWidth>0)&&!q(selector).disabled,"cards");
    const card=buttons().find(b=>b.textContent.includes("虚拟货币"));
    let cryptoCover=false;
    context.drawImage=function(image,x,y,w,h,...rest){
      if(w===455 && h===222 && image.naturalWidth===card.querySelector("img").naturalWidth) cryptoCover=true;
      return draw.call(this,image,x,y,w,h,...rest);
    };
    card.click();
    await wait(()=>q(".tf-cards .chosen")?.textContent.includes("虚拟货币"),"selected");
    for(const [key,n] of [["w",455],["h",222]]){
      const input=q('input[data-key="'+key+'"]');
      if(!input.disabled||Number(input.value)!==n)throw Error(key);
    }
    await wait(()=>JSON.parse(localStorage.getItem("divoom_local_watchfaces_v1")).some(r=>r.config.AppList?.[0]?.ItemList?.some(x=>x.ItemType===1072&&x.ItemValue==="1266")),"saved");
    await wait(()=>cryptoCover,"second component cover");
    context.drawImage=draw;
    return {groups,fallback,identifier,pixelNames,cards:buttons().length,cryptoCover,selected:q(".tf-cards .chosen").textContent};
  }
  try{
    await win.loadURL(origin);
    console.log(await web.executeJavaScript("("+check.toString()+")("+Number(process.argv[2])+")"));
  }finally{win.destroy();await server.close();}
}).then(()=>app.exit(0)).catch(e=>{console.error(e);app.exit(1)});
