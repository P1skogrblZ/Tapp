import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
function section(start, end) {
  const pos = html.indexOf('  function ' + start + '(');
  const until = html.indexOf('  function ' + end + '(', pos + 1);
  assert.ok(pos >= 0 && until > pos, start);
  return html.slice(pos, until);
}
const state = { cal: {}, foodClosed: {}, sessions: {}, mealFavorites: [] };
const ui = { date: '2026-12-18' };
const ctx = { state, ui, todayStr: () => '2026-12-18', DATE_RE: /^\d{4}-\d{2}-\d{2}$/ };
runInNewContext([
  ...['pad','pd','dstr','addDays','weekStart','setCount','pl'].map(name =>
    html.split('\n').find(line => line.startsWith('  function ' + name + '('))),
  section('eK', 'dayFat'), section('cleanFoodClosed','foodWeekDetails'),
  section('diaryHint','foodHead')
].join('\n'), ctx);

const start = ctx.foodWeekRange();
assert.equal(start, '2026-12-14');
assert.equal(ctx.foodWeek(start).avg.k, null);
assert.equal(ctx.weekStart('2027-01-03'), '2026-12-28');
assert.equal(ctx.addDays('2024-02-28', 1), '2024-02-29');

[2921, 2547, 2930, 2858, 2872, 4100].forEach((k, i) => {
  const d = ctx.addDays(start, i);
  state.cal[d] = [{k:k-100,p:20,f:12,c:14,n:'Сыр'}, {k:100,p:5,c:2,n:'сыр'}];
});
const week = ctx.foodWeek(start);
assert.equal(week.days.length,7);
assert.equal(week.count,5);
assert.equal(week.avg.k,2825.6);
assert.equal(Math.round(week.avg.k),2826);
assert.equal(week.avg.p,25);
assert.equal(week.avg.f,12);
assert.equal(week.avg.c,16);
assert.equal(week.days[5].include,false);
assert.equal(week.days[6].has,false);
assert.match(ctx.diaryHint(week), /5 из 5/); // repeated rows count once per day
assert.equal(ctx.foodWeek(start,true).avg.p,null);
state.foodClosed = ctx.cleanFoodClosed({
  [start]:true, '2026-12-15':true, '2026-12-16':'true', '2026-12-20':true, bad:true
},state.cal);
assert.deepEqual(Object.keys(state.foodClosed), [start,'2026-12-15']);
assert.equal(ctx.foodWeek(start,true).avg.k,2734);
assert.match(ctx.diaryHint(ctx.foodWeek(start,true)), /2 из 2/);
assert.deepEqual(Object.keys(ctx.cleanFoodClosed(undefined,state.cal)), []);
ui.foodRolling = true;
assert.equal(ctx.foodWeekRange(), '2026-12-12');
ui.date = '2026-12-15';
assert.equal(ctx.foodWeekRange(), '2026-12-12');
ui.date = '2026-12-11';
assert.equal(ctx.foodWeekRange(), '2026-12-05');
state.cal = {'2026-12-05':[200,450], '2026-12-06':[{k:0,p:1}]};
const legacy = ctx.foodWeek(ctx.foodWeekRange());
assert.equal(legacy.count,2);
assert.equal(legacy.missingMacros,true);
assert.equal(legacy.avg.k,325);
assert.equal(legacy.avg.p,0.5);
console.log('Food week passed: dates, averages, empty and future days, closure, rolling windows, legacy entries and local hints.');

Object.assign(ctx,{ic:()=>'', foodMac:()=>'', fmtShort:String, fmtDMY:String, fmtInt:String, esc:String,
  WDM:Array(7).fill(''), WD:Array(7).fill(''), macroValues:()=>''});
runInNewContext([
  html.split('\n').find(line=>line.startsWith('  function wIdx(')),
  section('dayFat','macroCheck'), section('foodWeekDetails','foodDate'), section('rangeChips','kcalSection')
].join('\n'),ctx);
Object.assign(ui,{date:'2026-12-18',foodRolling:false,foodReport:true,nutRange:7});
state.goals={};
state.cal={'2026-12-14':[2000], '2026-12-18':[400], '2026-12-19':[9999]};
state.foodClosed={'2026-12-14':true, '2026-12-19':true};
for (const filter of [false,true]) {
  ui.foodClosedOnly=filter;
  const report=ctx.foodWeek(ctx.foodWeekRange(),filter);
  const expected=filter ? 2000 : 1200;
  const count=filter ? 1 : 2;
  assert.equal(report.count,count);
  assert.equal(report.avg.k,expected);
  assert.equal(ctx.foodMonth(ui.date,filter).avg.k,expected);
  const weekly=ctx.dayStrip(report);
  assert.ok(weekly.includes(count+'/7'));
  assert.equal(weekly.match(/учтён в среднем/g).length,count);
  assert.match(weekly,/14 – 2026-12-20/);
  const monthly=ctx.foodMonthView();
  assert.match(monthly,/Декабрь 2026/);
  const history=ctx.nutHistory();
  assert.match(history,/2026-12-12 – 2026-12-18/);
  assert.equal(history.match(/data-act="nutopen"/g).length,count);
  for (const summary of [weekly,monthly,history]) {
    assert.ok(summary.includes(String(expected)));
    assert.match(summary,filter ? /только завершённых дней — 1/ : /дней с записями — 2, из них незавершённых — 1/);
  }
}
console.log('Food average labels passed: week, month, rolling history and closed-only denominators.');
