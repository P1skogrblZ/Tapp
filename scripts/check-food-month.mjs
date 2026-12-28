import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
function section(start, end) {
  const at = source.indexOf('  function ' + start + '(');
  const until = source.indexOf(end ? '  function ' + end + '(' : '\n', at + 1);
  assert.ok(at >= 0 && until > at, start);
  return source.slice(at, until);
}
const ui = {date:'2024-02-20', meal:'0'};
const state = {
  cal: {
    '2024-01-31':[120],
    '2024-02-01':[{n:'A',m:'0',g:100,k:112,p:3}, {n:'B',m:'1',k:18,p:2}],
    '2024-02-02':[],
    '2024-02-07':[{n:'C',m:'0',k:70}, {n:'D',m:'0',k:60}],
    '2024-02-20':[100],
    '2024-02-29':[800]
  },
  foodClosed:{'2024-02-01':true,'2024-02-02':true,'2024-02-29':true}
};
const ctx = {state, ui, todayStr:()=>ui.date, render(){}, setMsg(){}, tray:{slot:'0',picks:new Map()}};
runInNewContext([
  ...['pad','pd','dstr','addDays','eK','eP','eF','eC','r1'].map(name=>section(name)),
  section('foodPeriod','foodWeekRange'), section('mealId','cleanMealSlots'),
  section('previousMeals','repeatMealDates'), section('trayPortion','trayList'),
  section('mealEntry','appendMeals'), section('trayAction','trayInput')
].join('\n'), ctx);

const month = ctx.foodMonth(ui.date);
assert.equal(month.days.length,29);
assert.equal(month.days[0].date,'2024-02-01');
assert.equal(month.days.at(-1).date,'2024-02-29');
assert.equal(month.days.at(-1).include,false);
assert.equal(month.count,3);
assert.equal(month.avg.k,120);
assert.equal(month.missingMacros,true);
const closed = ctx.foodMonth(ui.date,true);
assert.equal(closed.count,1);
assert.equal(closed.avg.p,5);
assert.equal(closed.missingMacros,false);
assert.equal(ctx.foodMonth('2025-02-01').days.length,28);
assert.equal(ctx.foodMonth('2024-03-01').avg.k,null);
assert.equal(ctx.foodMonthStep('2024-01-31',1),'2024-02-29');
assert.equal(ctx.foodMonthStep('2025-01-02',-1),'2024-12-02');
assert.equal(ctx.foodMonthStep('2024-12-31',1),'2025-01-31');

const original = JSON.stringify(state);
const picks = ctx.tray.picks;
picks.set('manual',{entry:{n:'other'}});
ctx.trayAction('tv-repeat',{dataset:{}});
assert.equal(ctx.tray.repeatDate,'2024-02-07');
assert.equal(picks.size,3);
ctx.trayAction('tv-repeat',{dataset:{d:'2024-02-01'}});
assert.deepEqual([...picks.values()].map(item=>item.entry.n),['other','A']);
assert.equal(picks.get('repeat-0').entry.g,100);
assert.equal(JSON.stringify(state),original);
console.log('Food month passed: calendar boundaries, averages, closed days and meal date switching.');
