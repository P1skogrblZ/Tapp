import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
function section(first, last) {
  const pos = source.indexOf('  function ' + first + '(');
  const end = source.indexOf('  function ' + last + '(', pos);
  assert.ok(pos > 0 && end > pos);
  return source.slice(pos, end);
}
const ex = {name:'Жим', sets:[], warm:[{kg:50,reps:15}]};
const state = {exset:{},checkins:{}};
let target = {sets:3,kg:22,reps:11,why:'По прошлой тренировке'};
const ctx = {
  state,ui:{date:'2026-12-30'},ic:()=>'',esc:String,exerciseLabel:String,
  ciStatus:()=>null,targetFor:()=>target,lightExercise:(_,x)=>x.light
};
runInNewContext([
  section('weightText','stepFor'), section('wsOr','avgRir'),
  section('goalProgress','defaultsFor'), section('recBar','deloadHint')
].join('\n'), ctx);

const fact = () => ctx.planFact({exercises:[ex]});
function check(done, need = 2) {
  const hit = done === need;
  const goal = ctx.goalLine(ex,0);
  assert.equal(goal.includes('Цель выполнена'),hit);
  if (ex.sets.length) assert.equal(fact().includes('✓'),hit);
  if (need > 1) {
    const count = done + ' из ' + need;
    assert.ok(goal.includes(count));
    assert.equal((goal.match(/class="done"/g)||[]).length,done);
    if (ex.sets.length) assert.ok(fact().includes(count));
  } else assert.doesNotMatch(goal,/goal-count/);
}
check(0);
// One hundredth below the goal must not count, even with an extra rep.
ex.sets.push({kg:21.99,reps:12});
check(0);
ex.sets.push({kg:22,reps:11});
check(1);
ex.sets[0].kg=22.01;
check(2);
ex.sets=[];
ex.sets.push({kg:23,reps:15,d:true,dk:11,dr:5});
check(0);
assert.match(fact(),/дроп 23×15/);
ex.sets.push({kg:22,reps:11});
check(1);
ex.sets.push({kg:23,reps:10});
check(1);
ex.sets.at(-1).reps = 11;
check(2);
ex.sets.at(-1).kg = 21.5;
check(1);
ex.sets.at(-1).kg = 22;
ex.sets.at(-1).d = true;
check(1);
delete ex.sets.at(-1).d;
check(2);
ex.sets.push({kg:24.5,reps:15});
check(2);
ex.sets.splice(2);
ex.rec='d';
assert.match(ctx.goalLine(ex,0),/Показать цель снова/);
delete ex.rec;
state.exset[ex.name]={bo:.85};
check(1,1);
state.exset[ex.name]={};
target={kg:0,reps:11,sets:1};
ex.sets=[{kg:0,reps:11}];
check(1,1);
assert.match(ctx.goalLine(ex,0),/11 повт\./);
ex.plan={n:4};
assert.match(fact(),/по программе · 1 из 4/);
assert.doesNotMatch(fact(),/✓/);
ex.light=true;
assert.match(fact(),/лёгкая/);
delete ex.plan;
delete ex.light;
target=null;
assert.equal(ctx.goalLine(ex,0),'');
assert.doesNotMatch(fact(),/✓/);
console.log('PASS working targets, summary, edits, drops, warmups, single top set, bodyweight, light and program days.');
