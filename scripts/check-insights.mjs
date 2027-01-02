import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const today = '2026-12-21', name = 'Жим';
const state = {sessions:{}, exset:{}, body:[]};
const ctx = {state, ui:{date:today}, todayStr:()=>today, renderMemo:null, END_DATE:'9999-12-31',
  fmtShort:String, cyInfo:()=>({k:'del'}), saveLocal(){}, render(){}, setMsg(){}, document:{getElementById:()=>null}};
function section(a, b) {
  const pos = html.indexOf(a), end = html.indexOf(b,pos+1);
  assert.ok(pos>=0 && end>pos,a);
  return html.slice(pos,end);
}
function line(fn) {return section('  function '+fn+'(', '\n');}
runInNewContext([
  ...['pad','dstr','pd','addDays','fmtNum','fmtInt','e1rm','r1','plural','setCount'].map(line),
  section('  function pct(', '  function eK('),
  section('  function cleanExset(', '  function cleanCheckins('),
  section('  function sortedDates(', '  function tonCard('),
  section('  function recentSessions(', '  function progBadge('),
  section('  function ctxOf(', '  function goalLine('),
  section('  function dayDiff(', '  var MM_NEED'),
  section('  function exEmpty(', '  /* ---------- техника выполнения'),
].join('\n'),ctx);

const history = () => ctx.exHist(name);
const finding = () => ctx.exInsight(name,history(),today);
const target = () => ctx.targetBase(name,ctx.addDays(today,1));
function seed(items) {
  state.sessions = {};
  state.exset = {};
  for (const [i,[kg,reps,count=3]] of items.entries()) {
    const date=ctx.addDays(today,7*(i+1-items.length));
    state.sessions[date]={date,finished:true,exercises:[{name,sets:Array.from({length:count},()=>({kg,reps}))}]};
  }
  return state.sessions[today];
}

// A dated change starts a baseline for this variant only, even when added later.
const techDay=seed([[80,10],[80,10],[65,8],[60,8]]);
const changed=state.sessions[ctx.addDays(today,-7)].exercises[0];
changed.techChanged=true;
assert.equal(history().length,2);
assert.equal(ctx.lastBefore(name,ctx.addDays(today,-7)),null);
assert.equal(ctx.recentSessions(name,today,10).length,1);
assert.equal(ctx.targetBase(name,ctx.addDays(today,-7)),null);
assert.equal(ctx.exProgress(changed,ctx.addDays(today,-7)).title,'Новая техника');
assert.notEqual(finding()?.type,'regress');
changed.ctx='Смит';
assert.equal(history().length,3);
changed.ctx='';
techDay.exercises[0].techChanged=true;
assert.equal(history().length,1);
delete techDay.exercises[0].techChanged;
delete changed.techChanged;
assert.equal(history().length,4);

// Higher volume with 14 reps, where no Epley estimate is available.
seed([[45,10],[45,10],[42,10],[35,14]]);
assert.equal(finding().type,'volume');
// The estimates 60 -> 56 -> 51.3 can coexist with higher overall volume.
seed([[50,6],[50,6],[42,10],[38.5,10,4]]);
assert.equal(ctx.r1(history().at(-1).e),51.3);
assert.equal(finding().type,'volume');
seed([[50,6],[50,6],[42,10],[37.5,11]]);
assert.equal(finding().type,'volume');
assert.ok(history().at(-1).e < history().at(-2).e);
seed([[50,6],[50,6],[45,7],[39,9]]);
assert.ok(history().at(-1).vol > history().at(-2).vol);
assert.equal(finding().type,'volume');

// Two comparable and genuinely lower observations must still appear.
let s=seed([[70,12],[70,12],[70,9],[70,7]]);
assert.equal(finding().type,'regress');
assert.equal(finding().tgt,undefined);
s.light=true;
assert.equal(history().length,3);
assert.notEqual(finding()?.type,'regress');
assert.equal(target().reps,10);
delete s.light;
s.exercises[0].plan={dl:1};
assert.equal(history().length,3);
delete s.exercises[0].plan;
state.cycle={};
assert.equal(history().length,0);
delete state.cycle;

// A single set is a live measurement, not an entire previous session.
s=seed([[90,10],[89,10],[79,10,4],[69,10,1]]);
delete s.finished;
const ex=s.exercises[0], prev=ctx.lastBefore(name,today);
prev.sets[3]={kg:64,reps:8};
assert.equal(ctx.exTon(name,prev.sets,prev.date),2882);
assert.equal(ctx.e1rm(69,10),92);
const row=ctx.tonLine(ex,prev);
assert.match(row,/690 кг/);
assert.doesNotMatch(row,/−|%|ton-delta|class="tdl dn"/);
assert.equal(history().length,3);
assert.equal(target().kg,79);
const bench={name,sets:[{kg:20,reps:12},{kg:22,reps:10},{kg:22,reps:10}]};
const baseline={date:prev.date,sets:[{kg:58,reps:10}]};
assert.match(ctx.tonLine(bench,baseline),/tdl up.*↑ \+100 кг \(\+17%\)/);
assert.doesNotMatch(ctx.tonLine(bench,null),/↑|↓/);
assert.doesNotMatch(ctx.tonLine(bench,{...baseline,sets:bench.sets}),/↑|↓/);
assert.match(ctx.tonLine({name,sets:[{kg:50,reps:10,d:true,dk:20,dr:5}]},baseline),/↑ \+20 кг/);
s.finished=true;
assert.match(ctx.tonLine(ex,prev),/↓ −.*−76%/);
assert.equal(history().length,4);
assert.notEqual(finding()?.type,'regress');
s.light=true;
assert.doesNotMatch(ctx.tonLine(ex,prev),/ton-delta/);

s=seed([[70,12],[70,12],[70,9],[70,7]]);
delete s.finished;
assert.notEqual(finding()?.type,'regress');
s.dur=30;
assert.equal(finding()?.type,'regress');
state.sessions['2026-12-22']={finished:true,exercises:[ex]};
assert.equal(history().length,4);
seed([[70,12],[70,12],[70,6],[70,7]]);
assert.notEqual(finding()?.type,'regress');

seed(Array(4).fill([115,23]));
assert.equal(history().at(-1).e,0);
assert.doesNotMatch(JSON.stringify(finding()),/максимум|провал|прибавь|спад|засто/);
seed(Array(4).fill([13.6,16]));
assert.equal(finding().type,'ready');
assert.equal(target().kg,13.6);
assert.doesNotMatch(JSON.stringify(finding()),/14,6/);
ctx.document.getElementById=()=>({value:'2,25'});
ctx.insReply(name,'step','ready');
assert.equal(target().kg,15.85);
ctx.document.getElementById=()=>({value:'0'});
ctx.insReply(name,'step','ready');
assert.equal(target().kg,15.85);
ctx.insReply(name,'hold','ready');
state.exset=ctx.cleanExset(state.exset);
assert.equal(target().kg,13.6);
assert.ok(!finding());
delete state.exset[name].hold;
ctx.document.getElementById=()=>({value:'20'});
ctx.insReply(name,'reps','ready');
assert.equal(target().reps,17);
assert.equal(target().kg,13.6);
seed([[0,15],[0,15],[0,12],[0,10,1]]);
assert.notEqual(finding()?.type,'regress');
console.log('Exercise insights passed: volume, reps, high reps, comparable declines, active workouts, light sessions, progression settings.');

runInNewContext([
  line('pl'),line('esc'),line('repCount'),line('fmtSet'),
  section('  function fmtSets(', '\n  }')+'\n  }',
  section('  function tonCard(', '  function setCount('),
  section('  function homeStats(', '  /* ----- Прогресс: карта мышц'),
  section('  function series(', '  function bestEst('),
  section('  var RANGES =', '  function hasData(')
].join('\n'),ctx);
ctx.exerciseLabel=String;
const pull='Подтягивания с весом';
state.body=[{date:'2026-01-01',kg:82.1}];
const last=seed(Array(12).fill([10,8,1]));
for(const day of Object.values(state.sessions))day.exercises[0].name=pull;
last.exercises[0].sets=[{kg:5,reps:8},{kg:10,reps:11},{kg:10,reps:8},{kg:5,reps:10}];
last.exercises[0].warm=[{kg:5,reps:10}];
const point=ctx.series(pull).at(-1);
assert.deepEqual([point.reps,point.extra,Math.round(point.vol)],[37,280,3318]);
ctx.ui.range='all';
last.exercises[0].techChanged=true;
assert.equal(ctx.series(pull).length,12);
assert.equal(ctx.series(pull).at(-1).technique,today);
assert.match(ctx.tonCard(pull),/Новая техника/);
assert.doesNotMatch(ctx.tonCard(pull),/tdl up/);
delete last.exercises[0].techChanged;
const total=ctx.tonCard(pull);
assert.equal(total.match(/<li>/g).length,12);
assert.match(total,/Ещё 4 занятия/);
assert.match(total,/За всё время · 12 занятий/);
ctx.ui.range='1m';
const month=ctx.tonCard(pull);
assert.match(month,/За 30 дней · 5 занятий/);
assert.doesNotMatch(month,/<details>/);
assert.equal(month.match(/<li>/g).length,5);
assert.ok(month.includes(ctx.fmtInt(3317.7+4*92.1*8)+' кг'));
Object.assign(ctx, {dayKcal:()=>0, dayLine:()=>'', sessRun:()=>true, hms:()=> '1:06:34', ic:()=>''});
state.goals={};ctx.ui.info='vol';
assert.equal(ctx.sessionVolume(last),point.vol);
assert.ok(ctx.homeStats(last).includes(ctx.fmtInt(3318)+' кг'));
assert.match(ctx.homeStats(last),/82,1 кг × 37 повт/);
state.exset[pull]={bw:0};
assert.equal(ctx.series(pull).at(-1).vol,280);
assert.equal(ctx.sessionVolume(last),280);
assert.doesNotMatch(ctx.homeStats(last),/82,1 кг × 37 повт/);
delete state.exset[pull];

// Recreate an active workout whose external load is 6,458 kg. This is synthetic data.
delete last.finished;
last.exercises.push({name:'Жим',sets:[...Array.from({length:10},()=>({kg:46.9,reps:12})),{kg:50,reps:11}]});
assert.equal(ctx.repCount(last),168);
assert.equal(ctx.setCount(last),15);
assert.equal(ctx.sessionVolume(last,today),9495.7);
assert.ok(ctx.homeStats(last).includes(ctx.fmtInt(9496)+' кг'));
assert.equal(ctx.homeStats(last).match(/data-act="exercise-jump"/g).length,2);
assert.equal(ctx.sessionVolume(null,today),0);
state.body=[{date:today,kg:82.1},{date:'2026-01-03',kg:80}];
assert.equal(ctx.sessionVolume(last,'2026-01-02'),6458);
assert.equal(ctx.sessionVolume(last,'2026-01-03'),9418);
assert.equal(ctx.sessionVolume(last,today),9495.7);
Object.assign(last.exercises[0].sets[0],{d:true,dk:2,dr:5});
assert.equal(ctx.sessionVolume(last,today),9916.2);
assert.equal(ctx.repCount(last),173);
last.exercises[0].sets.pop();
assert.equal(ctx.sessionVolume(last,today),9045.2);
const machine='Брусья в тренажере';
assert.equal(ctx.exTon(machine,[{kg:49.5,reps:12}],today),594);
state.exset[machine]={bw:1};
assert.equal(ctx.exTon(machine,[{kg:49.5,reps:12}],today),1579.2);
assert.equal(ctx.exTon(pull,[{kg:0,reps:10}],today),821);
assert.equal(ctx.sessionVolume({exercises:[{name,sets:[{kg:0.15,reps:3}]},{name,sets:[{kg:0.05,reps:1}]}]},today),0.5);
state.body=[];
assert.match(ctx.homeStats(last),/нет замера веса тела/);
assert.equal(ctx.sessionVolume(last),6418);
// The custom keypad assigns .value and emits input. It cannot rely on a native change on blur.
let saved=0;
function field(id,value,kind) {
  return {id,value,dataset:{i:'0',j:'0',entryPad:kind},selectionStart:0,selectionEnd:value.length,
    focus(){},closest:()=>null,setSelectionRange(i){this.selectionStart=this.selectionEnd=i;},
    dispatchEvent(e){if(e.type==='change') ctx.savePostDrop();}};
}
const fields={'post-dk':field('post-dk','2','decimal'),'post-dr':field('post-dr','5','integer')};
const summary={};
const keySignals=[];
Object.assign(ctx,{Event,heldKey:null,touchSignal:ms=>keySignals.push(ms),entryPadInputId:'post-dk',cur:()=>last,app:{querySelector:()=>summary},
  document:{getElementById:id=>fields[id]},persistSession:()=>{saved++;return true},persistUi(){}});
runInNewContext([
  section('  function entryPadKey(', '  // A tap uses'),
  section('  function commitPadField(', "  document.addEventListener('visibilitychange'"),
  section('  function undoSnap(', '  function ssPending('),
  section('  function beginSetChange(', '  function postSetType('),
  section('  function savePostDrop(', '  /* ---------- каталог программ')
].join('\n'),ctx);
for (const key of '3,5') ctx.entryPadKey(key);
assert.deepEqual(keySignals,[6,6,6]);
assert.equal(saved,0);
ctx.commitPadField();
ctx.commitPadField();
assert.equal(saved,1);
ctx.entryPadInputId='post-dr';
ctx.entryPadKey('6');
ctx.commitPadField();
assert.equal(saved,2);
assert.equal(ctx.sessionVolume(last),6429);
assert.ok(summary.outerHTML.includes(ctx.fmtInt(6429)+' кг'));
assert.equal(last.exercises[0].sets[0].dk,3.5);
assert.equal(ctx.ui.undo.label,'правку дроп-сета');
assert.equal(JSON.parse(ctx.ui.undo.json).exercises[0].sets[0].dr,5);
for (const invalid of ['10','30','2.001','-1','']) {
  fields['post-dk'].value=invalid;
  ctx.savePostDrop();
  assert.equal(last.exercises[0].sets[0].dk,3.5);
  assert.equal(saved,2);
}
ctx.heldKey={count:1};
const initialCount=keySignals.length;
for (const key of '99') {ctx.entryPadKey(key);ctx.heldKey.count++;}
ctx.heldKey=null;
assert.equal(keySignals.length,initialCount+1);
ctx.commitPadField();
assert.equal(saved,2);
assert.equal(fields['post-dr'].value,'6');
console.log('Tonnage passed: actual load, date range, complete history, warmup and body weight setting.');

runInNewContext([
  section('  function bestEst(', '  function prevSessionBefore('),
  section('  function records(', '  function recList('),
  section('  function rmRound(', '  function progStep('),
  section('  function progTarget(', '  function progDraft('),
  section('  function tmGuess(', '  function tmInputs('),
  section('  var RM_LIFTS =', '\n')
].join('\n'), ctx);
Object.assign(ctx, {PD:{gvt:{}}, currentProgramSession:()=>true, progType:()=> 'gvt', progFacts:()=>null});
ctx.ui.date=today;
state.prog={id:'gvt'};
for (const lift of [pull,'Отжимания на брусьях']) {
  const ex={name:lift,sets:[],plan:{k:'1',lo:10}};
  const day=(kg,reps,variant='')=>({exercises:[{name:lift,sets:[{kg,reps}],ctx:variant}]});
  const earlier='2026-12-05', recent='2026-12-10';
  state.sessions={[earlier]:day(40,10),[recent]:day(45,5),[today]:{exercises:[ex]}};
  state.exset={};
  state.body=[{date:today,kg:81},{date:earlier,kg:80},{date:recent,kg:75}];
  assert.equal(ctx.bestEst(lift),160);
  assert.equal(ctx.bestEst(lift),ctx.records()[0].e);
  assert.equal(ctx.estimatedExtra(lift,0.6,today),15);
  state.sessions['2026-12-01']=day(95,5,'другая техника');
  state.sessions['2026-12-22']=day(95,10);
  assert.equal(ctx.bestEst(lift,today),160);
  // Existing work takes precedence. Exercise the GVT fallback without prior regular sets.
  const previous=ctx.lastBefore;
  ctx.lastBefore=()=>null;
  assert.equal(ctx.progTarget(ex).kg,15);
  state.body[0].kg=98;
  assert.equal(ctx.progTarget(ex).kg,0);
  state.body=[{date:today,kg:80}];
  assert.equal(ctx.bestEst(lift,today),0);
  assert.equal(ctx.progTarget(ex).kg,null);
  state.body=[];
  assert.equal(ctx.records().length,0);
  assert.equal(ctx.estimatedExtra(lift,0.6,today),null);
  state.exset[lift]={bw:0};
  assert.equal(ctx.progTarget(ex).kg,32.5);
  ctx.lastBefore=previous;
}
state.sessions={[today]:{exercises:[{name:'Жим лёжа',sets:[{kg:100,reps:1}]}]}};
assert.equal(ctx.tmGuess(1),90);
assert.equal(ctx.tmGuess(2),'');
console.log('Strength estimates passed: dated body weight, external load, GVT and TM.');
