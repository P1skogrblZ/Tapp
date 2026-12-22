import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const date = '2026-12-21';
function addDays(d, shift) {
  return new Date(Date.parse(d) + shift * 86400000).toISOString().slice(0, 10);
}
const state = {sessions: {}, exset: {}};
const ctx = {
  state, ui: {date}, addDays, todayStr: () => date,
  pd: d => new Date(d + 'T12:00:00'),
  dayType: () => 'train', progAt: act => act && {wi: 1},
  catalogExercise: n => n === 'press' ? {displayName:'Жим стоя'} : null
};
function section(start, end) {
  const pos = html.indexOf('  function ' + start + '(');
  const last = html.indexOf('  function ' + end + '(', pos + 1);
  assert.ok(pos >= 0 && last > pos);
  return html.slice(pos, last);
}
runInNewContext([
  section('cur','exVolume'), section('wIdx','dayType'), section('exerciseLabel','dayExerciseHeading'),
  html.match(/  function nrm\(t\)[^\n]+/)[0]
].join('\n'), ctx);
const picks = () => Array.from(ctx.dayExercises());
function log(offset, names, tag) {
  return state.sessions[addDays(date, offset)] = {
    exercises: names.map(name => ({name, sets:[{kg:10,reps:5}]})), prog: tag
  };
}
assert.deepEqual(picks(), []);
log(-91,['Old']);
log(7,['Future']);
const last = log(-7,['Жим стоя','press','Махи','Трицепс','Разово']);
last.exercises.push({name:'Разминка', warm:[{kg:5,reps:10}], sets:[]});
ctx.ui.date=addDays(date,-1);
assert.deepEqual(Array.from(ctx.dayExercises(date)),['Жим стоя','Махи','Трицепс','Разово']);
assert.equal(ctx.ui.date,addDays(date,-1));
ctx.ui.date=date;
assert.deepEqual(picks(), ['Жим стоя','Махи','Трицепс','Разово']);
log(-14,['Жим стоя','Махи','Трицепс']);
log(-21,['Жим стоя','Махи']);
log(-28,['Жим стоя']);
for (const offset of [-2,-3,-5,-9,-10,-12]) log(offset,['Приседания','Выпады']);
assert.deepEqual(picks(), ['Жим стоя','Махи','Трицепс']);
const current = log(0,['press']);
current.exercises[0].sets = [];
assert.deepEqual(picks(), ['Махи','Трицепс']);
state.exset['Трицепс'] = {off:date};
assert.deepEqual(picks(), ['Махи']);
current.exercises[0].name = 'Приседания';
assert.deepEqual(picks(), ['Выпады']);
current.finished = true;
assert.deepEqual(picks(), []);
delete state.sessions[date];
ctx.dayType = () => 'rest';
assert.deepEqual(picks(), []);
ctx.dayType = () => 'train';
state.prog = {id:'split'};
log(-4,['Тяга'],{id:'split',d:1});
log(-11,['Тяга'],{id:'split',d:1});
log(-18,['Жим'],{id:'split',d:0});
assert.deepEqual(picks(), ['Тяга']);
console.log('Daily exercises passed: weekday, repeats, aliases, shifts, programs, exclusions and rest.');
