import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const start = source.indexOf('  var releaseWeekSpace;');
const end = source.indexOf('  var dateDrag =',start);
assert.ok(start > 0 && end > start);

// A populated workout is replaced with a shorter rest day. The browser
// clamps the previous scroll offset as soon as the new layout is measured.
for (const height of [568,844,1024]) {
  const ui = {date:'2026-12-30'};
  const events = new Map(), style = {};
  const win = {
    innerHeight:height,scrollY:500,
    addEventListener:(k,fn)=>events.set(k,fn),
    removeEventListener:(k,fn)=>{if(events.get(k)===fn) events.delete(k);},
    scrollBy({top}) {
      const room = 840 + 112 + (parseFloat(style.marginBottom)||0) - height;
      win.scrollY = Math.max(0, Math.min(win.scrollY+top,room));
    }
  };
  let weekY = 630, focused;
  const strip = {getBoundingClientRect:()=>({top:weekY-win.scrollY})};
  const app = {
    style, getBoundingClientRect:()=>({bottom:840-win.scrollY}),
    querySelector:s=>s==='.day .week'?strip:{focus:options=>{focused=options.preventScroll;}}
  };
  const ctx = {ui,app,window:win,document:{body:{}},getComputedStyle:()=>({paddingBottom:'112px'}),
    render(){weekY=560;win.scrollBy({top:0});}};
  runInNewContext(source.slice(start,end),ctx);
  ctx.selectJournalDate('2026-12-31',{dataset:{act:'gotodate'}});
  assert.equal(ui.date,'2026-12-31');
  assert.equal(focused,true);
  assert.equal(strip.getBoundingClientRect().top,130);
  events.get('scroll')();
  assert.equal(win.scrollY,430);
  const oldSpace=parseFloat(style.marginBottom);
  win.scrollY-=30;
  events.get('scroll')();
  assert.equal(parseFloat(style.marginBottom),oldSpace-30);
  win.scrollY=0;
  events.get('scroll')();
  assert.equal(style.marginBottom,'');
  assert.equal(events.size,0);
}
console.log('PASS short rest days preserve calendar position and release extra scroll space.');
