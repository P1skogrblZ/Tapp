import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
function section(a, b) {
  const pos = html.indexOf(a), end = html.indexOf(b,pos+1);
  assert.ok(pos >= 0 && end > pos, a);
  return html.slice(pos,end);
}

const prior = {date:'2026-12-01',sets:[{kg:10,reps:9},{kg:15,reps:7},{kg:20,reps:10}]};
const ex = {name:'Жим',sets:[]}, session = {exercises:[ex],t0:1};
const inputs = {'kg-0':'10','rp-0':'9'};
let time = 0, writable = false, badge = '', pulses = 0, turns = 0, revealed = [];
const arrows = {animate(frames) {
  assert.match(frames[0].transform, /rotate/);
  turns++;
}};
const card = {
  querySelectorAll:()=>[],
  querySelector:sel=>sel === '.repeat-knight svg' && badge.includes('repeat-knight') ? arrows : null
};
const ctx = {
  ui:{date:'2026-12-08',drafts:{}}, state:{exset:{}},cur:()=>session,
  performance:{now:()=>time},document:{hidden:false,getElementById:id=>({value:inputs[id]})},
  app:{querySelector:()=>({closest:()=>card})},reducedMotion:{matches:false},
  navigator:{vibrate:()=>pulses++},fxOn:k=>k==='h',renderMemo:null,
  recentSessions:()=>[prior],lastBefore:()=>prior,petOn:()=>false,stepFor:()=>1,
  bestOf:sets=>Math.max(...sets.map(s=>s.kg*(1+s.reps/30))),
  exTon:(_,sets)=>sets.reduce((n,s)=>n+s.kg*s.reps,0),
  num:Number,advOn:()=>true,noSave:false,setOptions:new WeakMap(),setPanels:new WeakSet(),
  undoSnap(){},persistSession:()=>writable,beginSetChange:()=>ex.sets.length,
  commitSetChange:n=>{if(!writable) ex.sets.length=n;return writable;},
  rollbackSetChange:()=>{ex.sets.pop();return false;},
  hideEntryPad(){},persistUi(){},journalEpoch:0,beforeSet:()=>({level:1,xp:0}),
  afterSet:()=>({level:1,xp:10}),setCount:()=>ex.sets.length,
  weightText:String,fmtNum:String,r1:Number,progAfterSet(){},ssPending:()=>false,
  startRest(){},AWARDS:[],setMsg(){},esc:s=>s,motivPick:()=> 'Отлично',
  render:()=>{badge=ctx.progBadge(ex,ctx.ui.date);},
  revealWorkoutEntry:(exercise,set)=>{assert.equal(exercise,ex); revealed.push(set);}
};
runInNewContext([
  section('  function wsOr(', '\n'),
  section('  function weightUnits(', '\n'),
  section('  function finishHall(', '\n  }')+'\n  }',
  section('  function exProgress(', '  /* ---------- food database'),
  section('  function touchSignal(', '  function buzz('),
  section('  var recentSetTap =','  // Pending types'),
  "function copySets(){var a='rep',i=0,s=cur(),b={dataset:{m:'same'}};" +
    section("    else if (a === 'rep')", "    else if (a === 'setedit')").replace('else if','if') + '}'
].join('\n'),ctx);

ctx.addSet(0);
ctx.copySets();
assert.deepEqual([ex.sets.length,pulses,turns,revealed.length],[0,0,0,0]);

writable = true;
ctx.addSet(0);
ctx.addSet(0);
ctx.render();
assert.match(badge,/Повторил подход/);
assert.deepEqual([ex.sets.length,pulses,turns,revealed.length],[1,1,1,1]);

// The first row still matches, the newly saved row does not.
time += 400;
inputs['rp-0']='6';
ctx.addSet(0);
assert.deepEqual([pulses,turns],[2,1]);

ex.sets=[];
ctx.copySets();
assert.equal(ex.sets.length,prior.sets.length);
assert.equal(revealed.at(-1),ex.sets.at(-1));
assert.match(badge,/Держишь уровень/);
assert.deepEqual([pulses,turns],[3,2]);
ctx.render();
ctx.renderSetChange(0);
ctx.reducedMotion.matches=true;
ex.sets=[];
ctx.copySets();
assert.equal(revealed.at(-1),ex.sets.at(-1));
assert.match(badge,/repeat-knight/);
assert.deepEqual([pulses,turns],[4,2]);

ctx.reducedMotion.matches=false;
ctx.document.hidden=true;
ex.sets=[];
ctx.copySets();
assert.deepEqual([pulses,turns],[4,2]);
ctx.document.hidden=false;
delete arrows.animate;
ex.sets=[];
ctx.copySets();
assert.deepEqual([pulses,turns],[5,2]);
assert.equal(revealed.at(-1),ex.sets.at(-1));
// Swapping a personal companion must not recolor exercise milestones.
ctx.petOn=()=>true;
ctx.state.pet={id:'k-iron',voice:'auto'};
const result=ctx.progBadge({name:'Жим',sets:[{kg:33,reps:9}]});
assert.match(result,/Новый рекорд/);
assert.match(result,/prog\/knight-record-thumbs-up-v1.png/);
assert.match(result,/Отлично/);
assert.match(ctx.finishHall('victory'),/prog\/knight-record-thumbs-up-v1.png/);
assert.match(ctx.finishHall('standing'),/prog\/knight-level-held-proud-v1.png/);
ctx.state.pet={id:'q-steel',voice:'off'};
const silent=ctx.progBadge({name:'Жим',sets:[{kg:33,reps:9}]});
assert.match(silent,/prog\/knight-record-thumbs-up-v1.png/);
assert.doesNotMatch(silent,/Отлично/);
assert.match(ctx.progBadge({name:'Жим',sets:[{kg:33,reps:9}],techChanged:true}),/prog\/knight-first-entry-thoughtful/);
assert.doesNotMatch(ctx.progBadge({name:'Жим',sets:[{kg:10,reps:9,d:1}]}),/repeat-knight/);
assert.doesNotMatch(ctx.progBadge({name:'Жим',sets:[{kg:9.99,reps:9}]}),/repeat-knight/);
ctx.weightText=n=>String(Math.round(n*100)/100).replace('.',',');
const heavier=ctx.exProgress({name:'Жим',sets:[{kg:20.01,reps:9}]},ctx.ui.date);
assert.equal(heavier.title,'Больше вес');
assert.match(heavier.sub,/\+0,01 кг/);
console.log('Repeat feedback passed: new matches, copy, last row, failed writes, double taps, redraw, reduced motion, background and missing WAAPI.');
