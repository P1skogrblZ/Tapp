import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
function section(a,b) {
  const pos=html.indexOf('  function '+a+'('), end=html.indexOf('  function '+b+'(',pos+1);
  assert.ok(pos>0 && end>pos,a);
  return html.slice(pos,end);
}
const today='2026-01-20', state={sessions:{},exset:{}};
const ctx={state, ui:{date:today}, todayStr:()=>today, renderMemo:null, petOn:()=>false, selectedAvatar:()=>({file:''}),
  ic:()=>'',bwOn:()=>false,exerciseLabel:s=>s,fmtShort:String};
function line(fn) {
  const pos=html.indexOf('  function '+fn+'(');
  assert.ok(pos>=0,fn);
  return html.slice(pos,html.indexOf('\n',pos));
}
runInNewContext([
  ...['pad','dstr','pd','addDays','cur','setCount','ctxOf','weightText','pl','plural','esc'].map(line),
  section('sortedDates','exVolume'),section('workoutClosed','lightSwitch'),
  section('bestSetsByLoad','spiritMilestone'),section('pathSummary','homeStats')
].join('\n'),ctx);

function add(offset,reps,kg=13.6,variant='') {
  const date=ctx.addDays(today,offset);
  const ex={name:'Махи',ctx:variant,sets:reps.map(r=>({kg,reps:r})),warm:[{kg,reps:100}]};
  const day=state.sessions[date]??={exercises:[]};
  day.exercises.push(ex);
  return ex;
}
const read=()=>ctx.pathSummary(today);
assert.equal(read().days,0);
assert.doesNotMatch(ctx.homePathCard(),/NaN|%|максимум/);
add(-30,[2]);
add(-29,[13]);
add(-27,[25],15);
add(-26,[23],13.6,'Иная техника');
add(-25,[1],90);
add(-24,[1],100);
add(-23,[22]).sets[0].d=true;
add(-22,[24]).sets[0].pain=true;
add(-21,[26]).plan={dl:1};
add(-20,[27]);
state.sessions[ctx.addDays(today,-20)].light=true;
add(1,[50]);
add(0,[42]);
assert.equal(read().gains.length,0);
const improved=add(-18,[16]);
add(-18,[14]);
add(-12,[12]);
let h=read();
assert.equal(h.gains[0].count,1);
assert.equal(h.gains[0].delta,3);
assert.equal(h.gains[0].peak.ex,improved);
assert.equal(h.gains[0].first.date,ctx.addDays(today,-29));
assert.match(ctx.homePathCard(),/13,6 кг · 13 → 16/);
assert.equal(ctx.pathSummary(ctx.addDays(today,-19)).gains[0].peak.date,ctx.addDays(today,-29));
state.exset['Махи']={from:ctx.addDays(today,-19)};
assert.equal(read().gains.length,0);

state.exset={}; state.sessions={};
add(-10,[10,8,7]);
add(-9,[10,10,10,10]);
assert.equal(read().gains.length,0);
const increased=add(-8,[10,9,9]);
assert.equal(read().gains[0].count,3);
assert.match(ctx.homePathCard(),/25 → 28<br>за 3 подхода/);
increased.sets.pop();
assert.equal(read().gains.length,0);
add(0,[11,8,7]);
assert.equal(read().gains.length,0);
state.sessions[today].finished=true;
assert.equal(read().gains[0].delta,1);
state.sessions[today].light=true;
assert.equal(read().gains.length,0);
assert.equal(read().days,4);
assert.doesNotMatch(ctx.homePathCard(),/максимум|%/);
console.log('Home path passed: best set, equal set counts, lighter days, no singles, exclusions, edits and date boundaries.');
