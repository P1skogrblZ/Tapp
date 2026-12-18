import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const date = '2026-12-18', clock = Date.UTC(2026,11,18,14);
const effects = [];
const session = {t0:clock - 76*60000, exercises:[{sets:[]}]};
const choice = {hidden:true,scrollIntoView(){},querySelector(){return flag;}};
const flag = {setAttribute(){},focus(){}};
const ctx = {
  ui:{date}, todayStr:()=>date, cur:()=>session, Date:{now:()=>clock},
  document:{getElementById:()=>choice,querySelector:()=>flag},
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
  section('  function toggleFinishChoice(', '  function dayLine(')
].join('\n'),ctx);

ctx.toggleFinishChoice(true);
ctx.confirmWorkout(date); // no sets yet
session.exercises[0].sets.push({kg:10,reps:5});
ctx.confirmWorkout('2026-12-17'); // old control after day change
ctx.toggleFinishChoice(false);
ctx.confirmWorkout(date);
assert.deepEqual(effects,[]);
assert.equal(session.finished,undefined);
ctx.toggleFinishChoice(true);
ctx.confirmWorkout(date);
ctx.confirmWorkout(date); // double tap
assert.deepEqual(effects,[[date,76,true],'stop','render','summary']);

for (const day of ['2026-12-17', date]) {
  effects.length=0;
  delete session.dur;
  delete session.finished;
  ctx.ui.date=day;
  session.t0=clock-(day===date?6:1)*3600000;
  ctx.confirmWorkout(day);
  assert.equal(session.dur,undefined);
  assert.equal(session.finished,true);
  assert.equal(effects.includes('stop'),day===date);
}
console.log('Workout finish: cancellation, date changes, duplicate taps, duration and persistence passed.');
