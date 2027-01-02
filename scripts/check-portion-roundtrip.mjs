import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
function section(start,end){
 const a=html.indexOf(start),b=html.indexOf(end,a+start.length);
 assert.ok(a>=0&&b>a,start); return html.slice(a,b);
}
const today='2026-12-18', start='2026-12-14';
const state={cal:{},foodClosed:{},goals:{protein:100}};
const ui={date:today,meal:'0',mealCollapsed:{}};
let grams='100',msgs=[];
const ctx={state,ui,noSave:false,saveInfo:{ok:true},setMsg:s=>msgs.push(s),actionFeedback(){},persistCal(){},
 document:{getElementById:()=>({value:grams}),querySelector:()=>null},hideEntryPad(){},render(){},undoSnap(){},
 DATE_RE:/^\d{4}-\d{2}-\d{2}$/,todayStr:()=>today};
runInNewContext([
 ...['pad','dstr','pd','addDays','fmtNum','fmtInt','foodPrecision'].map(fn=>section('  function '+fn+'(', '\n')),
 section('  function eK(e)','  function macroCheck('),
 section('  function protLevel(', '  var PCAP'),
 section('  function mealId(v)', '  function cleanMealSlots('),
 section('  var tray = null;', '  function trayQuick('),
 section('  function recentMeals(', '  function mealQuickHtml('),
 section('  function cleanMealFavorites(', '  function cur('),
 section('  function sameRecord(', '  function mergeArrayRecords('),
 section('  function trayAction(', '  function trayInput('),
 section('  function changePortion(', '  function mealEntryRow('),
 section('  function mealEntry(o)', '  var chartDrag = null;'),
 section('  function cleanFoodClosed(', '  function foodMonthStep('),
 section('  function foodReportMacros(', '  function foodMonthView('),
 section('  function foodMac(', '  function diaryHint('),
 'function sanitizeDiary(o){var out={cal:{}};',
 section("    if (o.cal && typeof o.cal === 'object')", '    return out;'),
 'return out;}'
].join('\n'),ctx);
const macros=e=>[ctx.eK(e),ctx.eP(e),ctx.eF(e),ctx.eC(e)];
const daily=d=>[ctx.dayKcal(d),ctx.dayProtein(d),ctx.dayFat(d),ctx.dayCarbs(d)];
const period=w=>['k','p','f','c'].map(key=>w.avg[key]);
const entry=(f,g)=>ctx.mealEntry(ctx.trayValue(f,g));
const edit=(row,g)=>{ui.portionEdit=row;state.cal[today]=[row];grams=String(g);ctx.changePortion(0);return state.cal[today][0];};
const issue=(name,got,expected)=>assert.deepEqual(got,expected,name);
console.log('Build',html.match(/<meta name="tapp-build" content="(\d+)"/)?.[1]);
assert.deepEqual(period(ctx.foodWeek(start)),[null,null,null,null]);
assert.equal(ctx.foodWeek(start).count,0);
assert.match(ctx.foodReportMacros(ctx.foodWeek(start)),/Нет записей/);
const drink=entry({n:'Напиток',k:44,p:8,f:0,c:2.8,bs:'ml'},250);
assert.deepEqual(macros(drink),[110,20,0,7]);
assert.equal(drink.bs,'ml');
const food=entry({n:'Яйцо',k:150,p:12,f:10,c:2},75);
assert.deepEqual(macros(food),[113,9,7.5,1.5]);
assert.deepEqual(macros(ctx.mealEntry({n:'Ввод',p:5,f:10,c:25})),[210,5,10,25]);
assert.deepEqual(macros(ctx.mealEntry({n:'Указано',k:218,p:5,f:10,c:25})),[218,5,10,25]);
const old=ctx.sanitizeDiary({cal:{[start]:[200,'450',0,-2,'abc'],[today]:[food,drink],['2026-12-19']:[9000]},foodClosed:{[today]:true}});
Object.assign(state,old);
assert.deepEqual(daily(start),[650,0,0,0]);
assert.deepEqual(daily(today),[223,29,7.5,8.5]);
const w=ctx.foodWeek(start);assert.equal(w.missingMacros,true);
assert.equal(w.count,2);assert.equal(w.days[5].include,false);
assert.deepEqual(period(w),[436.5,14.5,3.75,4.25]);
assert.deepEqual(period(ctx.foodWeek(start,true)),[223,29,7.5,8.5]);
console.log('PASS diary, ml, grams, fallback, legacy, weekly averages, closed-only, missing and future days');
const banana={n:'Банан',k:89,p:1.1,f:0.3,c:22.8};
issue('Resize banana 10g to 200g',macros(edit(entry(banana,10),200)),macros(entry(banana,200)));
const milk={n:'Напиток',k:52,p:2.8,f:2.5,c:4.7,bs:'ml'};
issue('Resize drink 200ml to 1ml then back',macros(edit(edit(entry(milk,200),1),200)),macros(entry(milk,200)));

// Reject rounded-away portions before they create empty days that vanish on import.
assert.equal(entry({n:'Огурец',k:15,p:0.8,f:0.1,c:2.8},1),false);
assert.match(msgs.at(-1),/округления/);
state.cal={[today]:[{k:130,p:28.9},{k:150,p:35.3}]};
ctx.appendMeals([{k:160,p:35.8}]);
const total=ctx.dayProtein(today);
assert.equal(total,100);
assert.equal(ctx.foodWeek(start).avg.p,100);
assert.equal(ctx.protLevel(total,100),'beast');
assert.equal(msgs.at(-1),'Цель по белку выполнена!');
assert.equal(ctx.protLevel(99.9,100),'strong');

// Restore the exact basis from a backup. Old rows use only their own numbers.
const small=entry(milk,1);
const saved=ctx.sanitizeDiary({cal:{[today]:[small]},foodClosed:{[today]:true}});
assert.equal(saved.foodClosed[today],true);
const imported=saved.cal[today][0];
assert.ok(ctx.sameMealRows([small],[imported]));
assert.deepEqual(macros(edit(imported,200)),[104,5.6,5,9.4]);
assert.equal(state.cal[today][0].bs,'ml');
const legacy={k:112,p:2.3,n:'Банан',g:100,m:'0'};
assert.deepEqual(macros(edit(legacy,200)),[224,4.6,0,0]);
assert.ok(ctx.sameMealRows([legacy],[{m:'0',...legacy,f:0}]));
const altered=entry({...milk,k:53},1);
assert.deepEqual(macros(small),macros(altered));
assert.equal(ctx.sameMealRows([small],[altered]),false);
const preview=ctx.mergeMapRecords('Питание',{a:[small],b:[legacy]},{a:[altered],b:[{m:'0',...legacy}]},null,ctx.sameMealRows);
assert.deepEqual(Array.from(preview.conflict),['a']);
assert.deepEqual(Array.from(preview.same),['b']);
for(const base100 of [{},null,[],[52,2.8,2.5,4.7,1],['52',2.8,2.5,4.7],[Infinity,0,0,0],[NaN,0,0,0],[52,-1,0,0],[10,0,0,0],[1001,0,0,0],[52,0,101,0]]){
  const invalid=ctx.sanitizeDiary({cal:{[today]:[{...small,base100}]}}).cal[today][0];
  assert.equal(invalid.base100,undefined);
  assert.deepEqual(macros(invalid),macros(small));
}
const yesterday=ctx.addDays(today,-1);
state.cal={[yesterday]:[small]};ui.meal='0';
ctx.startTray({id:'0'});
ctx.trayAction('tv-repeat',{dataset:{}});
const repeated=ctx.tray.picks.get('repeat-0').entry;
assert.deepEqual(macros(edit(repeated,200)),[104,5.6,5,9.4]);
const history=ctx.tray.history.yesterday[0];
assert.deepEqual(macros(entry(history,200)),[104,5.6,5,9.4]);
state.mealFavorites=ctx.cleanMealFavorites([{id:'drink',...small}]);
assert.deepEqual(macros(entry(ctx.trayFood('portion-drink'),200)),[104,5.6,5,9.4]);
console.log('PASS portion resizing, exact protein goals, old rows, import, repeat meal, history and favorites');
