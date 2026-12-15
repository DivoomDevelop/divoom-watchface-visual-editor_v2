const {app,BrowserWindow}=require("electron");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
app.setPath("userData",fs.mkdtempSync(path.join(os.tmpdir(),"tf-drag-")));
app.disableHardwareAcceleration();
app.on("window-all-closed",()=>{});
app.whenReady().then(async()=>{
  const {createServer}=await import("vite");
  const server=await createServer({server:{host:"127.0.0.1",port:0,open:false}});
  await server.listen();
  const origin="http://127.0.0.1:"+server.httpServer.address().port;
  const win=new BrowserWindow({show:false,width:1600,height:1100,webPreferences:{backgroundThrottling:false}});
  const web=win.webContents;
  web.session.webRequest.onBeforeRequest({urls:["http://*/*","https://*/*"]},(d,cb)=>cb({cancel:!d.url.startsWith(origin+"/")||d.url.includes("/divoom-")}));
  const js=code=>web.executeJavaScript(code);
  const pause=n=>new Promise(r=>setTimeout(r,n));
  try{
    await win.loadURL(origin);
    await js(`(async()=>{
      const q=s=>document.querySelector(s);
      async function wait(fn){for(let i=0;i<200;i++){if(fn())return;await new Promise(r=>setTimeout(r,50))}throw Error("timeout")}
      await wait(()=>q("#local-watchface-list .local-watch-row-main"));
      q("#btn-new-watchface").click();
      await wait(()=>q("#local-save-named-dialog").open);
      q("#local-save-named-input").value="Drag QA";q("#local-save-named-submit").click();
      await wait(()=>q(".disp-picker-category")&&!q("#local-save-named-dialog").open);
      window.readBox=()=>["x","y","w","h"].map(k=>Number(q('input[data-key="'+k+'"]').value));
      window.setField=(s,v,evt="change")=>{const el=q(s);el.value=v;el.dispatchEvent(new Event(evt,{bubbles:true}))};
      setField("#input-zoom","50","input");
    })()`);
    async function drag(fx,fy,dx,dy,expected){
      await pause(120);
      const [x,y,w,h]=await js("readBox()");
      const [left,top,sx,sy]=await js(`(()=>{const c=document.querySelector("#watchface-canvas"),r=c.getBoundingClientRect();return [r.left+c.clientLeft,r.top+c.clientTop,c.clientWidth/800,c.clientHeight/1280]})()`);
      const p={x:Math.round(left+(x+w*fx)*sx),y:Math.round(top+(y+h*fy)*sy)};
      const end={x:p.x+Math.round(dx*sx),y:p.y+Math.round(dy*sy)};
      web.sendInputEvent({type:"mouseMove",...p});
      web.sendInputEvent({type:"mouseDown",...p,button:"left",clickCount:1});
      await pause(60);
      web.sendInputEvent({type:"mouseMove",...end,modifiers:["leftButtonDown"]});
      web.sendInputEvent({type:"mouseUp",...end,button:"left",clickCount:1});
      await pause(120);
      const actual=await js("readBox()");
      console.log(actual);
      if(actual.some((n,i)=>Math.abs(n-expected[i])>1))throw Error("expected "+expected);
    }
    await drag(.5,.5,40,20,[140,520,600,120]);
    await drag(1,1,-100,60,[140,520,500,180]);
    await drag(0,.5,-40,40,[100,520,540,180]);
    await drag(.5,0,20,-20,[100,500,540,200]);
    await drag(1,.5,220,0,[100,500,700,200]);
    await pause(1200);
    const saved=await js(`JSON.parse(localStorage.getItem("divoom_local_watchfaces_v1")).find(r=>r.name==="Drag QA").config.ItemList[0]`);
    if(saved.w!==700||saved.h!==200)throw Error("save failed");
    await js('setField(".disp-picker-category","tf.components")');
    await drag(.5,.5,-60,20,[40,520,700,200]);
    console.log("PASS");
  }finally{win.destroy();await server.close();}
}).then(()=>app.exit(0)).catch(e=>{console.error(e);app.exit(1)});
