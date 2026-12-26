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
s.finished=true;
assert.match(ctx.tonLine(ex,prev),/−76%/);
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
