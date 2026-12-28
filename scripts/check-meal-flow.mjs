import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
function section(start, end) {
  const left = source.indexOf(start);
  const right = source.indexOf(end, left + start.length);
  assert.ok(left !== -1 && right > left, start);
  return source.slice(left, right);
}
const date = '2026-10-12';
const rows = [{n:'Напиток', k:94, g:235, bs:'ml', m:'0'}];
const state = {sessions:{}, cal:{[date]:rows}, foodClosed:{[date]:true}};
const previousUndo = {date, foodOnly:true, label:'изменение порции'};
const ui = {date, undo:previousUndo, kmenu:0};
const saveInfo = {ok:true};
const messages = [];
let fail = true;
let stored = JSON.stringify(state);
const ctx = {
  ui, state, saveInfo, noSave:false, render(){}, setMsg(text){messages.push(text)},
  persistCal(){
    saveInfo.ok = !fail;
    if (!fail) stored = JSON.stringify(state);
  }
};
runInNewContext([
  section('  function undoSnap(', '  function undoBar('),
  section('  function replaceFoodRows(', '  function appendMeals('),
  'function tap(a, b={dataset:{k:"0"}}) { if(false) {}',
  ...['kdel','undo'].map(key=>section("    else if (a === '"+key+"') {", "\n    else if (a === ")),
  '}'
].join('\n'), ctx);

// Removing the final entry must not lose the old undo or the completion mark on failure.
ctx.tap('kdel');
assert.equal(state.cal[date], rows);
assert.equal(rows.length, 1);
assert.equal(ui.undo, previousUndo);
assert.equal(ui.kmenu, 0);
assert.equal(state.foodClosed[date], true);
assert.equal(JSON.stringify(state), stored);

fail = false;
ctx.tap('kdel');
assert.equal(state.cal[date], undefined);
assert.equal(state.foodClosed[date], undefined);
assert.equal(JSON.stringify(state), stored);
const pending = ui.undo;
assert.equal(pending.foodClosed, true);

fail = true;
ctx.tap('undo');
assert.equal(ui.undo, pending);
assert.equal(JSON.stringify(state), stored);
assert.equal(messages.length, 0);
ctx.noSave = true;
ctx.tap('undo');
assert.equal(ui.undo, pending);
assert.equal(JSON.stringify(state), stored);

ctx.noSave = fail = false;
ctx.tap('undo');
assert.equal(ui.undo, null);
assert.equal(state.foodClosed[date], true);
assert.deepEqual(JSON.parse(stored).cal[date], rows);
assert.equal(JSON.stringify(state), stored);
assert.equal(messages.at(-1), 'Действие отменено.');
console.log('Meal deletion and undo passed, including failed writes, read-only mode and retry.');
