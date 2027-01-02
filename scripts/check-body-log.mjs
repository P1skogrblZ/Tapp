import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
function section(a,b) {
  const pos=html.indexOf(a), end=html.indexOf(b,pos+1);
  assert.ok(pos>0 && end>pos,a);
  return html.slice(pos,end);
}
function line(name) {return section('  function '+name+'(', '\n');}
const today='2026-03-04';
const state={body:[],measurements:[],exset:{}};
const ui={tab:'progress',sub:'',range:'3m',date:'2026-02-13'};
let accept, saved, fail=false;
const ctx={
  state,ui,todayStr:()=>today,renderMemo:null,noSave:false,saveInfo:{},LS_KEY:'test',
  journalInside:true,journalRaw:null, journalRevision:0, journalConflict:null,
  localStorage:{getItem(){return saved?JSON.stringify(saved):null;},setItem(key,data){if(fail) throw Error('full'); saved=JSON.parse(data);}},
  render(){},setMsg(){},scheduleSnap(){},hideEntryPad(){},window:{scrollY:40,scrollTo(){}},
  askAction(options,yes){accept=yes;}
};
runInNewContext([
  ...['pad','pd','dstr','addDays','fmtNum','fmtDMY','lastWeight'].map(line),
  section('  var DATE_RE =','\n'),
  section('  function writeJournal(', '  var recoveryReady='),
  section('  function saveLocal()', '  function loadLocal()'),
  section('  function saveJournalField(', '  function persistCal('),
  section('  function exVolume(', '  function tonDelta('),
  section('  var RANGES =', '  function hasData('),
  section('  var BODY_FIELDS=', '  function viewProgress('),
  section('  function cleanMeasurements(', '  function cleanProf(')
].join('\n'),ctx);

// The render index and the live lookup must agree for out-of-order measurements.
const initialBody=state.body;
state.body=[{date:'2026-03-03',kg:82},{date:'2026-02-25',kg:80},{date:'2026-03-01',kg:81}];
for (const memo of [null,{}]) {
  ctx.renderMemo=memo;
  assert.equal(ctx.bodyAt('2026-02-24'),0);
  assert.equal(ctx.bodyAt('2026-02-25'),80);
  assert.equal(ctx.bodyAt('2026-03-02'),81);
  assert.equal(ctx.bodyAt('2026-03-04'),82);
}
state.body[2].kg=81.5;
ctx.renderMemo={};
assert.equal(ctx.bodyAt('2026-03-02'),81.5);
ctx.renderMemo=null;
state.body=initialBody;
assert.equal(ctx.validBodyDay('2026-02-29'),false);
assert.equal(ctx.validBodyDay('2024-02-29'),true);
assert.equal(ctx.validBodyDay('2026-03-05'),false);
for(const kg of ['','9','401','82 кг','1e2','82,3,7','-80','NaN']) {
  assert.ok(ctx.readBodyValues('body',{kg}).error,kg);
}
ctx.openBodyLog();
const log=ui.bodyLog;
assert.equal(log.date,today);
assert.equal(ctx.lastWeight(),null);
log.draft.kg='82,1';
ctx.saveBodyDay();
assert.equal(saved.body[0].kg,82.1);
assert.equal(ctx.bodyAt('2026-03-01'),0);
assert.equal(ctx.lastWeight(),82.1);
ctx.selectBodyDay('2026-02-22','body');
log.draft.kg='80.5';
ctx.selectBodyDay(log.date,'measurements');
log.draft.arm='34,5';
ctx.saveBodyDay();
ctx.selectBodyDay(log.date,'body');
assert.equal(log.draft.kg,'80.5');
ctx.saveBodyDay();
assert.equal(ctx.bodyAt('2026-03-01'),80.5);
assert.equal(ctx.lastWeight(),82.1);
assert.equal(saved.measurements[0].arm,34.5);
log.draft.kg='80';
ctx.saveBodyDay();
assert.equal(saved.body.length,2);
assert.equal(ctx.exTon('Подтягивания',[{kg:10,reps:5}],'2026-03-01'),450);
assert.equal(ctx.exTon('Подтягивания',[{kg:10,reps:5}],today),460.5);
assert.equal(ctx.bodyRows('body')[0].date,today);
assert.equal(ui.date,'2026-02-13');
assert.equal(ctx.rangePts([{date:'2026-01-03'},{date:today}],'1m').length,1);
assert.equal(ui.range,'3m');
fail=true;
log.draft.kg='81';
ctx.saveBodyDay();
assert.equal(ctx.bodyAt('2026-03-01'),80);
assert.equal(saved.body[0].kg,80);
fail=false;
ctx.deleteBodyDay(today);
assert.equal(saved.body.length,2);
accept();
assert.equal(ctx.lastWeight(),80);
assert.equal(saved.body.length,1);
assert.equal(saved.measurements.length,1);
ctx.deleteBodyDay(log.date);
accept();
assert.equal(ctx.lastWeight(),null);
assert.equal(log.draft.kg,undefined);
assert.equal(ctx.cleanMeasurements(Array.from({length:400},(_,i)=>({date:ctx.addDays(today,-i),arm:35}))).length,400);
ctx.closeBodyLog();
assert.equal(ui.tab,'progress');
console.log('PASS dated readings, edits, calculation dates, drafts, deletion, storage errors, long histories and independent chart ranges');
