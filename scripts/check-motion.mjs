import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const version = html.match(/<meta name="tapp-build" content="(\d+)">/)[1];
assert.ok(sw.includes("const SHELL_CACHE = 'trainlog-shell-v" + version + "';"));
const between = (start, end) => {
  const pos = html.indexOf(start), last = html.indexOf(end, pos + 1);
  assert.ok(pos > 0 && last > pos);
  return html.slice(pos, last);
};
const calls = [];
const field = key => ({ textContent:key, animate:(_, config) => calls.push(config.duration) });
const now = field('580 кг'), delta = field('0 кг');
const card = {
  querySelectorAll:() => [now, delta],
  querySelector:sel => sel === '.prog-beast' ? {classList:{add:name=>calls.push(name)}} : null
};
let haptics = true;
const ctx = {
  document:{hidden:false}, navigator:{vibrate:v => calls.push(v)}, fxOn:k => k === 'h' && haptics,
  reducedMotion:{matches:false},
  app:{querySelector:() => ({closest:() => card})},
  render:() => { now.textContent='680 кг'; }
};
runInNewContext(between('  function touchSignal(', '  function actionFeedback('),ctx);
ctx.touchSignal(12);
ctx.document.hidden=true;
ctx.touchSignal(10);
ctx.document.hidden=false;
haptics=false;
ctx.touchSignal(10);
haptics=true;
ctx.navigator.vibrate=()=>{throw new Error('device unavailable');};
ctx.touchSignal(10);
delete ctx.navigator.vibrate;
ctx.touchSignal(10);
assert.deepEqual(calls,[12]);
ctx.renderSetChange(0,'record');
assert.deepEqual(calls,[12,245,'new-best']);
ctx.renderSetChange(0,'');
ctx.reducedMotion.matches=true;
now.textContent='580 кг';
ctx.renderSetChange(0,'record');
assert.equal(now.textContent,'680 кг');
assert.deepEqual(calls,[12,245,'new-best']);

let time=50, success=false;
const ex={name:'Контроль',sets:[]}, session={exercises:[ex],t0:1};
const inputs={'kg-0':'20','rp-0':'10'};
const saveEvents=[];
const log={
  ui:{date:'2026-12-19',drafts:{}}, state:{exset:{}},cur:()=>session,
  performance:{now:()=>time},document:{getElementById:id=>({value:inputs[id]})},
  num:Number,advOn:()=>true,noSave:false,setOptions:new WeakMap(),setPanels:new WeakSet(),
  undoSnap:()=>{},persistSession:()=>success,rollbackSetChange:()=>{ex.sets.pop();return false;},
  hideEntryPad:()=>{}, persistUi:()=>{},actionFeedback:()=>saveEvents.push('saved'),
  exProgress:()=>ex.sets.length?{lvl:'beast',title:'Рекорд',sub:'Новый'}:null,
  totalXP:()=>1, lvInfo:()=>({l:1,xp:1}),earnedIds:()=>[],streakInfo:()=>({n:1}),setCount:()=>ex.sets.length,
  weightText:String,progAfterSet:()=>{},ssPending:()=>false,startRest:()=>{},AWARDS:[],setMsg:()=>{},
  renderSetChange:(_,mode)=>saveEvents.push(mode),revealWorkoutEntry:()=>{}
};
runInNewContext(between('  var recentSetTap =','  // Pending types'),log);
log.addSet(0);
assert.deepEqual(saveEvents,[]);
success=true;
log.addSet(0);
log.addSet(0);
assert.equal(ex.sets.length,1);
assert.deepEqual(saveEvents,['saved','record']);
inputs['rp-0']='11';
log.addSet(0);
assert.equal(ex.sets.length,2);
time+=310;
log.addSet(0);
assert.equal(ex.sets.length,3);
assert.deepEqual(saveEvents,['saved','record','saved','','saved','']);
console.log('PASS motion, haptics, failed writes, double taps, build compatibility');
