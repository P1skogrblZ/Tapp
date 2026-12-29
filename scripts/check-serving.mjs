import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
function section(start, end = '\n') {
  const pos = source.indexOf(start);
  const until = source.indexOf(end, pos + start.length);
  assert.ok(pos >= 0 && until > pos, start);
  return source.slice(pos, until);
}

const state = {foods:[], mealFavorites:[], recipes:[]};
const ui = {meal:null};
const ctx = {
  state, ui, tray:{picks:new Map()}, FOODS:[], localDb:{}, recFood(){},
  todayStr:()=> '2026-12-29', saveInfo:{ok:true}, noSave:false, saveLocal(){},
  render(){}, setMsg(){}, touchSignal(){}, reducedMotion:{matches:true},
  document:{getElementById:()=>null}
};
runInNewContext([
  section('  var DATE_RE ='),
  ...['r1','num','nfU','per','nrm','normName','nfHasExtra'].map(fn=>section('  function '+fn+'(')),
  section('  function saveJournalField(', '  function persistCal('),
  section('  function foodPrecision(', '  function cleanRecipes('),
  section('  function cleanMealFavorites(', '  function cur('),
  section('  function allFoods(', '  function favoriteProductsHtml('),
  section('  function foodGrams(', '  function foodRes('),
  section('  function portionAmount(', '  function trayList('),
  section('  function chooseTrayPortion(', '  function trayAction('),
  section('  function mealEntry(', '  function replaceFoodRows('),
  section('  function handleCode(', '  function nfU('),
  section('  function saveFood(', '  function nfHasExtra('),
  section('  function findDup(', '  function nutLine('),
  section('  var CAT_COLS =', '  function readCatalog('),
  section('  var LBL_KEYS', '  var lblCanvas'),
  section('  function lblFieldValue(', '  function lblBasisButton('),
  section('  function lblApply(', '  function swapCands('),
  'function tap(a, dataset={}) { const b={dataset}; if(false) {}',
  ...['foodpick','food-favorite','foodedit','nfbs','dupopen','lblbasis']
    .map(key=>section("    else if (a === '"+key+"') {", "\n    else if (a === ")),
  '}'
].join('\n'), ctx);

function applyLabel(text, basis) {
  const res = ctx.parseLabel(text);
  ui.lbl = {res};
  res.edited = Object.fromEntries(['k','p','f','c'].map(k=>[k,ctx.lblFieldValue(k,res)]));
  if (basis) ctx.tap('lblbasis', {v:basis});
  ctx.lblApply();
  assert.equal(ui.lbl, null);
}
function pick(id, expected) {
  ui.foodG = '';
  ctx.chooseTrayPortion(id);
  assert.equal(ui.foodSel, id);
  assert.equal(ui.foodG, expected);
  assert.equal(ctx.tray.picks.size, 0, 'Choosing a product must not log a meal');
}

// A per-bottle scan is normalized once. Reopening offers the bottle, not 100 ml.
const barcode = '4811485045051';
ui.foodNew = true;
ui.nf = {...ctx.newNf(barcode), n:'Напиток, молочный'};
applyLabel('На 1 упаковку\nМасса нетто 250 мл\n110 ккал\nБелки 20 г\nЖиры 0 г\nУглеводы 7,5 г');
ctx.saveFood();
assert.equal(ui.foodG, '250');
state.foods = ctx.cleanFoods(JSON.parse(JSON.stringify(state.foods)));
const [food] = state.foods;
assert.deepEqual([food.ug,food.bs,food.k,food.p,food.f,food.c], [250,'ml',44,8,0,3]);
const {id} = food;
pick(id, '250');
const entry = ctx.mealEntry(ctx.trayValue(ctx.tray.portion, ctx.foodGrams(ctx.tray.portion)));
assert.deepEqual([entry.g,entry.bs,entry.k,entry.p,entry.c], [250,'ml',110,20,7.5]);
ui.foodG = '';
ctx.handleCode(barcode);
assert.equal(ui.foodG, '250');
for (const action of ['foodpick','dupopen']) {
  ui.foodG = '';
  ctx.tap(action, {id});
  assert.equal(ui.foodG, '250');
}

// The favorite snapshot remains usable even with no catalog entry.
ctx.tap('food-favorite');
state.mealFavorites = ctx.cleanMealFavorites(JSON.parse(JSON.stringify(state.mealFavorites)));
state.foods = [];
pick(id, '250');
assert.equal(ctx.tray.portion.bs, 'ml');
state.foods = [food];

// Invalid edits, or a failed write, must not overwrite the saved amount.
ctx.tap('foodedit', {id});
assert.equal(ui.nf.portion, '250');
for (const invalid of ['0','-1','5000,01','10,123','50 г']) {
  ui.nf.portion = invalid;
  ctx.saveFood();
  assert.equal(state.foods[0], food);
}
ui.nf.portion = '212,75';
ctx.saveInfo.ok = false;
ctx.saveFood();
assert.equal(state.foods[0], food);
ctx.saveInfo.ok = true;
ctx.saveFood();
pick(id, '212,75');
assert.equal(entry.g, 250);
assert.equal(entry.k, 110);

// Preserve fractional servings through export, import and unit changes.
const json = JSON.parse(ctx.catText('json')).foods;
const csv = ctx.parseCsv(ctx.catText('csv'));
assert.equal(json[0].serving_size, 212.75);
assert.equal(csv[0].serving_size, '212.75');
for (const rows of [json,csv]) {
  state.foods = [];
  ctx.importFoods(rows, 'catalog');
  assert.equal(ui.impLog.add, 1);
  assert.equal(state.foods[0].ug, 212.75);
  assert.equal(state.foods[0].bs, 'ml');
  assert.equal(state.foods[0].k, 44);
}
ctx.importFoods([{...json[0],serving_size:0}], 'invalid');
assert.equal(ui.impLog.err, 1);
assert.equal(state.foods[0].ug, 212.75);
const legacy = {...json[0]};
delete legacy.serving_size;
ctx.importFoods([legacy], 'legacy');
assert.equal(ui.impLog.upd, 1);
pick(id, '212,75');
ctx.importFoods([{...legacy,basis:'g'}], 'legacy');
pick(id, '100');
assert.equal(ctx.tray.portion.bs, undefined);
ctx.tap('foodedit', {id});
ui.nf.portion = '75';
ctx.tap('nfbs', {v:'g'});
assert.equal(ui.nf.portion, '75');
ctx.tap('nfbs', {v:'ml'});
assert.equal(ui.nf.portion, undefined);
ctx.saveFood();
pick(id, '100');

// A second column can specify the serving even when nutrition is read per 100 g.
applyLabel('Пищевая ценность 100 г 330 г\nБелки 9 г 30 г\nЖиры 0,15 г 0,5 г\nУглеводы 4,8 г 16 г');
assert.equal(ui.nf.k, '');
assert.equal(ui.nf.p, '9');
assert.equal(ui.nf.portion, 330);
applyLabel('На 100 г\nБелки 9 г');
assert.equal(ui.nf.portion, 330, 'A new scan in the same units keeps the known serving');
applyLabel('На 100 мл\nБелки 9 г');
assert.equal(ui.nf.portion, undefined);
applyLabel('На 100 г На 250 мл\nБелки 4 г 10 г');
assert.equal(ui.nf.portion, undefined, 'Do not infer a weight from a volume');
applyLabel('100 мл 250 мл\nУглеводы 4 г 10 г', 'g');
assert.equal(ui.nf.bs, 'g');
assert.equal(ui.nf.portion, undefined, 'Changing the label unit clears the original size');
console.log('Serving sizes passed for scans, repeat picks, favorites, edits and catalog import/export.');
