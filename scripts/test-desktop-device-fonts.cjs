const assert = require("node:assert/strict");
const test = require("node:test");
const logic = import("../src/editor/deviceFonts.js");

test("new layers prefer installed Tahoma and fall back to another device TTF", async () => {
  const {fontCatalog, defaultTextFont} = await logic;
  const fonts = fontCatalog([{id:0}, {id:-1}, {id:1.5}, {id:4,type:0}, {ID:6}, {id:126}]);
  assert.deepEqual([...fonts.keys()], [4,6,126]);
  assert.equal(defaultTextFont(fonts),126);
  fonts.delete(126);
  assert.equal(defaultTextFont(fonts),6);
});

test("reject invalid text fonts and skip non-text containers", async () => {
  const {fontCatalog, invalidFontLayer} = await logic;
  const rows = [{disp:261,font:0},{disp:13,font:0},{disp:49,font:126}];
  const check = () => invalidFontLayer(rows,fontCatalog([{id:126}]),row => row.disp===49);
  assert.equal(check(),-1);
  for (const font of [0,-1,999999,undefined,1.25]) {
    rows[2].font = font;
    assert.equal(check(),2);
  }
});
