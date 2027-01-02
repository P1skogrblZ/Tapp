import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const date = '2026-12-18', clock = Date.UTC(2026,11,18,14);
const effects = [];
const session = {t0:clock - 76*60000, exercises:[{sets:[]}]};
const ok = {closest:s=>s==='button'?ok:null}, cancel={closest:s=>s==='.sec'?cancel:null};
const dialog = {
  open:false, showModal(){this.open=true;}, close(){this.open=false;},
  querySelector(sel){return sel==='.decision-ok'?ok:{};}
};
const ctx = {
  journalTurn:fn=>fn(),
  ui:{date}, todayStr:()=>date, cur:()=>session, Date:{now:()=>clock},
  document:{getElementById:()=>dialog}, ic:()=>'', fmtInt:String, sessionVolume:()=>50, plural:()=>'',
  persistSession:d=>effects.push([d,session.dur,session.finished]),
  restStop:()=>effects.push('stop'), render:()=>effects.push('render'), finishView:()=>effects.push('summary')
};
function section(start,end) {
  const pos=html.indexOf(start), last=html.indexOf(end,pos+1);
  assert.ok(pos>=0 && last>pos);
  return html.slice(pos,last);
}
runInNewContext([
  section('  function setCount(', '  function repCount('),
  section('  function sessRun(', '  function timeTxt('),
  section('  function askAction(', '  function dayLine(')
].join('\n'),ctx);

ctx.askFinish(date);
assert.equal(dialog.open,false); // no sets yet
session.exercises[0].sets.push({kg:10,reps:5});
ctx.askFinish(date);
ctx.ui.date='2026-12-17';
dialog.onclick({target:ok});
ctx.ui.date=date;
for (const target of [cancel,dialog]) {
  ctx.askFinish(date);
  assert.equal(dialog.open,true);
  dialog.onclick({target});
  assert.equal(dialog.open,false);
}
ctx.askFinish(date);
dialog.oncancel({preventDefault(){}});
assert.equal(dialog.open,false);
assert.deepEqual(effects,[]);
assert.equal(session.finished,undefined);
ctx.askFinish(date);
ctx.ui.undo={date,label:'смену техники'};
const click=dialog.onclick;
click({target:ok});
click({target:ok}); // duplicate tap
assert.equal(ctx.ui.undo,null);
assert.deepEqual(effects,[[date,76,true],'stop','render','summary']);

for (const day of ['2026-12-17', date]) {
  effects.length=0;
  delete session.dur;
  delete session.finished;
  ctx.ui.date=day;
  session.t0=clock-(day===date?6:1)*3600000;
  ctx.askFinish(day);
  dialog.onclick({target:ok});
  assert.equal(session.dur,undefined);
  assert.equal(session.finished,true);
  assert.equal(effects.includes('stop'),day===date);
}
console.log('Workout finish: cancellation, date changes, duplicate taps, duration and persistence passed.');
