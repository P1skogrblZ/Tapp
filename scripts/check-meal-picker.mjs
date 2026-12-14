import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
function section(start, end) {
  const pos = html.indexOf(start);
  const until = html.indexOf(end, pos + start.length);
  assert.ok(pos >= 0 && until > pos, start);
  return html.slice(pos, until);
}

const today = '2026-12-13', yesterday = '2026-12-12';
const lunch = { m: '1', n: 'Суп', g: 250, k: 180 };
const milk = { m: '0', n: 'Напиток', g: 200, bs: 'ml', k: 104, p: 5.6, f: 5, c: 9.4 };
const state = { cal: { [today]: [lunch], [yesterday]: [milk, lunch] } };
const ui = { date: today, meal: '0' };
let saves = 0, undo = 0;
const ctx = {
  state, ui, saveInfo: {ok: true}, noSave: false,
  setMsg() {}, proteinGoal: () => 0,
  persistCal() { saves++; }, undoSnap() { undo++; },
  mealById: () => ({ id: '0' }), document: {querySelector: () => null},
  render() {}, lblCanvas: null
};
runInNewContext([
  section('  function eK(e)', '  function proteinGoal()'),
  section('  function recentMeals(', '  function mealQuickHtml()'),
  section('  function mealId(v)', '  function cleanMealSlots('),
  section('  var tray = null;', '  function trayQuick('),
  section('  function mealEntry(o)', '  var chartDrag = null;')
].join('\n'), ctx);

// A 330 g label rounded to hundredths per 100 g must not lose a kcal.
assert.equal(ctx.portionKcal({k:57.12},330),188.5);
assert.equal(ctx.mealEntry(ctx.trayValue({n:'Напиток',k:57.12},330)).k,189);
ctx.startTray({id:'0'});
assert.equal(ctx.tray.recent.length, 1);
assert.deepEqual(ctx.previousMeal('0').rows.map(e => e.n), ['Напиток']);
const drink = ctx.tray.recent[0];
assert.ok(ctx.traySelect(drink, 200));
assert.ok(ctx.traySelect(drink, 125));
assert.equal(ctx.tray.picks.size, 1);
assert.equal(ctx.traySelect(drink, 6000), false);
assert.equal(ctx.trayGrams(drink), 125);
const manual = ctx.trayPortion({ n:'Тост', k:0, p:3, c:20, g:50 }, 'manual-1');
assert.ok(ctx.traySelect(manual, 50));
assert.equal(ctx.tray.picks.get('manual-1').entry.k, 92);
assert.equal(saves, 0);
assert.deepEqual(state.cal[today], [lunch]);

ui.meal = '1';
ctx.trayExit(true);
assert.equal(saves, 0);
ui.meal = '0';
ctx.saveInfo.ok = false;
ctx.trayExit(true);
assert.deepEqual(state.cal[today], [lunch]);
assert.equal(ctx.tray.picks.size, 2);
ctx.saveInfo.ok = true;
undo = 0;
ctx.trayExit(true);
assert.equal(undo, 1);
assert.equal(saves, 2);
assert.equal(state.cal[today].length, 3);
assert.equal(state.cal[today][1].k, 65);
assert.equal(state.cal[today][1].bs, 'ml');
assert.equal(state.cal[today][2].m, '0');
assert.equal(state.cal[yesterday][0].g, 200);
assert.equal(ui.meal, null);
console.log('Meal picker passed: portion updates, units, slot isolation, batch save and retry.');
