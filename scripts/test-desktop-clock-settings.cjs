const assert = require("node:assert/strict");
const test = require("node:test");
const logic = import("../src/editor/clockSettings.js");
const item = (disp=49) => ({disp,x:0,y:0,w:160,h:120,item_id:disp===261?"SubClockId_1":"row"});
test("slot 20 fits, slot 21 refused, deletion leaves stable keys", async()=>{
  const {assignSlot,problems,syncSettings}=await logic;
  const cfg={ItemList:[]};
  function insert(){
    const row=item(261);
    assignSlot(cfg.ItemList,row);
    cfg.ItemList.push(row);
    syncSettings(cfg,{ItemId:row.item_id,ItemName:"a.webp",ItemType:1000,ItemValue:"123",ItemValueName:"A",ItemValueS:["0"]});
  }
  for(let i=0;i<20;i++)insert();
  assert.equal(cfg.AppNum,1);
  assert.deepEqual(problems(cfg),[]);
  assert.throws(insert,/20/);
  cfg.ItemList.shift();
  insert();
  assert.equal(cfg.ItemList[0].item_id,"SubClockId_2");
  assert.equal(cfg.ItemList.at(-1).item_id,"SubClockId_1");
  assert.equal(cfg.AppList[0].ItemList.length,20);
});
test("text channels, album separation, encoding, changes and clearing",async()=>{
  const {definition,syncSettings,appFields}=await logic;
  for(const [d,key] of [[49,"UserMessage"],[291,"UserMessage1"],[410,"UserMessage"],[419,"UserMessage10"],[453,"UserMessage16"],[394,"PhotoAlbumId3"],[447,"PhotoAlbumId2"],[444,"PhotoAlbumId21"]])
    assert.equal(definition(d).key,key);
  const c={ItemList:[item(),item(410)],NameCn:"test"};
  const row={ItemId:"UserMessage",ItemName:"Text",ItemType:0,ItemValue:"中文&50%=\n"};
  syncSettings(c,row);
  const saved=structuredClone(c);
  saved.AppList[0].AppID=99;
  assert.equal(new URLSearchParams(c.AppList[0].Config).get("UserMessage"),row.ItemValue);
  assert.deepEqual(appFields(c,saved),{});
  syncSettings(c,{...row,ItemValue:"changed"});
  assert.equal(appFields(c,saved).AppList[0].AppID,99);
  assert.equal(appFields(c).AppList[0].AppID,0);
  c.ItemList.pop();syncSettings(c);assert.equal(c.AppNum,1);
  c.ItemList=[];assert.deepEqual(appFields(c,saved),{AppList:[],AppNum:0});
});
test("bounds across four edges, rotation, invalid size, suggested correction",async()=>{
  const {problems}=await logic;
  for(const d of [4,49,234,261,131]){
    const check=patch=>problems({ItemList:[{...item(d),...patch}]}).filter(x=>!x.message.includes("请完成"));
    assert.deepEqual(check({x:640,y:1160}),[]);
    for(const patch of [{x:-1},{x:641},{y:-1},{y:1161},{angle:90}]) {
      const bad=check(patch);
      assert.equal(bad.length,1);
      assert.deepEqual(check({...patch,...bad[0].fix}),[]);
    }
    assert.equal(check({w:801}).length,1);
    assert.equal(check({h:0}).length,1);
  }
});

test("issues identify the visible row and show the actual and corrected coordinates", async () => {
  const {problems} = await logic;
  const layers = [item(220), {...item(156),item_id:"",y:1161}, {...item(254),y:1160}];
  const visible = layers.filter(layer => layer.disp !== 220);
  const check = () => problems({ItemList:visible},800,1280,d => d === 156 ? "月/日" : "温度");
  const issues = check();
  assert.deepEqual(issues.map(issue => issue.index),[0]);
  assert.ok(issues[0].message.startsWith("#0 · 月/日 · Y 1161 → 1160 px"));
  Object.assign(visible[issues[0].index],issues[0].fix);
  assert.equal(layers[1].y,1160);
  assert.deepEqual(check(),[]);
  visible[1].x = 641;
  assert.ok(check()[0].message.startsWith("#1 · 温度 · X 641 → 640 px"));
});
