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
const state = {sessions:{}, cal:{[date]:rows}, foodClosed:{[date]:true},
  mealSlots:{}, mealFavorites:[], recipes:[], foods:[{id:'one',n:'Test',k:10}]};
const previousUndo = {date, foodOnly:true, label:'изменение порции'};
const ui = {date, undo:previousUndo, kmenu:0};
const saveInfo = {ok:true};
const messages = [], signals = [];
let fail = true;
let stored = JSON.stringify(state);
const ctx = {
  ui, state, saveInfo, noSave:false, render(){}, setMsg(text){messages.push(text)},
  reducedMotion:{matches:true}, touchSignal:ms=>signals.push(ms),
  todayStr:()=>date, document:{getElementById:id=>id==='food-picker'?null:{value:'Test'}},
  saveLocal(){ctx.persistCal()}, askAction:(opts,fn)=>fn(),
  rowToFood:r=>({f:{...r}}), normName:s=>s, findDup:()=>null, findFood:id=>state.foods.find(f=>f.id===id),
  tray:null, dayProtein:()=>0, proteinGoal:()=>0, actionFeedback(){},
  persistCal(){
    saveInfo.ok = !fail;
    if (!fail) stored = JSON.stringify(state);
  }
};
runInNewContext([
  section('  function saveJournalField(', '  function persistCal('),
  section('  function undoSnap(', '  function undoBar('),
  section('  function mealEntry(', '  var chartDrag = null;'),
  section('  var MEALS =', '  function two('),
  section('  function portionEditor(', '  function mealEntryRow('),
  section('  function portionAmount(', '  function traySelect('),
  section('  function esc(', '\n'),
  section('  function r1(', '\n'),
  section('  function num(', '\n'),
  section('  function eK(', '  function dayFat('),
  section('  function foodPrecision(', '  function cleanRecipes('),
  section('  function cleanMealFavorites(', '  function cur('),
  section('  function nfU(', '\n'),
  section('  function saveFood(', '  function nfFrom('),
  section('  function validateFood(', '  function nutLine('),
  section('  function per(', '\n'),
  section('  function importFoods(', '  function readCatalog('),
  'function tap(a, b={dataset:{k:"0"}}) { if(false) {}',
  ...['kdel','undo','mealsave','meal-fav-save','meal-fav-remove','food-close-day','recsave','recdel','food-favorite','fooddel']
    .map(key=>section("    else if (a === '"+key+"') {", "\n    else if (a === ")),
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

// Neither the journal nor an earlier undo may change until the write succeeds.
function retry(fn, checkFailed) {
  const undo = ui.undo, before = stored, count = messages.length;
  fail = true;
  fn();
  assert.equal(messages.length, count);
  assert.equal(stored, before);
  assert.equal(JSON.stringify(state), before);
  assert.equal(ui.undo, undo);
  checkFailed?.();
  fail = false;
  fn();
  assert.notEqual(stored, before);
  assert.equal(JSON.stringify(state), stored);
}
retry(()=>ctx.appendMeals([{n:'Test',k:10,m:'1'}]));
retry(()=>ctx.tap('food-close-day'));
assert.equal(state.foodClosed[date], undefined);
retry(()=>ctx.tap('undo'));
assert.equal(state.cal[date].length, 1);
assert.equal(state.foodClosed[date], undefined);
ui.mealAdd = true;
retry(()=>ctx.tap('mealsave'), ()=>assert.equal(ui.mealAdd,true));
assert.equal(state.mealSlots[date].length, 1);
ui.mealFavDraft = {date,index:0};
retry(()=>ctx.tap('meal-fav-save'), ()=>assert.ok(ui.mealFavDraft));
assert.equal(state.mealFavorites[0].bs, 'ml');
retry(()=>ctx.tap('meal-fav-remove',{dataset:{id:state.mealFavorites[0].id}}));
ui.rec = {n:'R',por:'1',w:'',ing:rows};
retry(()=>ctx.tap('recsave'), ()=>assert.ok(ui.rec));
retry(()=>ctx.tap('recdel',{dataset:{id:state.recipes[0].id}}));
retry(()=>ctx.importFoods([{n:'Test',k:12},{n:'New',k:20}], 'demo.json'), ()=>assert.equal(ui.impLog,undefined));
assert.equal(state.foods[0].k,12);
assert.equal(state.foods.length,2);
assert.equal(ui.impLog.add,1);
assert.equal(ui.impLog.upd,1);
ui.nfEditId = 'one';
ui.foodNew = true;
ui.nf = {...ctx.newNf(''),n:'Revised',k:'14'};
retry(()=>ctx.saveFood(), ()=>{
  assert.equal(state.foods[0].n,'Test');
  assert.equal(ui.nf.n,'Revised');
  assert.equal(ui.foodNew,true);
});
assert.equal(state.foods[0].n,'Revised');
assert.equal(ui.foodSel,'one');
retry(()=>ctx.tap('food-favorite'),()=>assert.deepEqual(signals,[]));
assert.equal(state.mealFavorites[0].productId,'one');
assert.deepEqual(signals,[12]);
retry(()=>ctx.tap('food-favorite'),()=>assert.deepEqual(signals,[12]));
assert.deepEqual(signals,[12,7]);
retry(()=>ctx.tap('fooddel',{dataset:{id:'one'}}));
assert.equal(state.foods.length,1);
console.log('Meal additions, closure, favorites, slots, recipes, product edits and catalog import passed after retry.');

// Changing amount and meal is a single edit, including for a collapsed custom meal.
const custom = state.mealSlots[date][0].id;
const picker = {value:custom}, field = {value:'100'};
ctx.document.getElementById = ()=>field;
ctx.document.querySelector = sel=>sel==='#portion-meal'?picker:null;
ctx.hideEntryPad = ()=>{};
ctx.ic = ()=>'';
ui.mealCollapsed = {[custom]:true};
ui.portionEdit = state.cal[date][0];
assert.match(ctx.portionEditor(ui.portionEdit,0), /value="0" selected/);
retry(()=>ctx.changePortion(0), ()=>{
  assert.equal(ui.portionEdit,state.cal[date][0]);
  assert.equal(ui.mealCollapsed[custom],true);
});
assert.equal(ui.mealCollapsed[custom],undefined);
assert.equal(ui.portionEdit,null);
assert.equal(state.cal[date][0].m,custom);
assert.equal(state.cal[date][0].g,100);
assert.equal(state.cal[date][0].bs,'ml');
assert.equal(state.cal[date][0].k,40);
retry(()=>ctx.tap('undo'));
assert.deepEqual(JSON.parse(stored).cal[date],rows);

// A legacy entry without a meal must not be assigned silently.
delete state.cal[date][0].m;
stored = JSON.stringify(state);
ui.portionEdit = state.cal[date][0];
assert.match(ctx.portionEditor(ui.portionEdit,0), /value="" selected>Без приёма/);
picker.value = '';
field.value = '235';
ctx.changePortion(0);
assert.equal(ui.undo,null);
assert.equal(state.cal[date][0].m,undefined);
ui.portionEdit = state.cal[date][0];
picker.value = '2';
retry(()=>ctx.changePortion(0));
assert.equal(state.cal[date][0].m,'2');
retry(()=>ctx.tap('undo'));
assert.equal(state.cal[date][0].m,undefined);
console.log('Meal move, size change, unassigned entries, retry and undo passed.');
