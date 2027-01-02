import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
function section(a,b){
  const start=html.indexOf(a), end=html.indexOf(b,start+1);
  assert.ok(start>=0 && end>start,a);
  return html.slice(start,end);
}
const date='2026-01-03';
const current={date,t0:100,exercises:[{name:'A',sets:[{kg:40,reps:8}]}]};
const prior={date,json:JSON.stringify(current),label:'previous'};
const ui={date,undo:prior,drafts:{A:{kg:'42'}}};
const state={sessions:{[date]:current}};
const cur=()=>state.sessions[date], ex=()=>cur().exercises[0];
let writable=false;
const ctx={
  state,ui,cur,journalTurn:fn=>fn(),noSave:false,cycleLight:()=>false,saveInfo:{},fmtShort:String,
  saveLocal(){ctx.saveInfo.ok=writable;},persistUi(){},render(){},setMsg(){},
  setOptions:new WeakMap(), setPanels:new WeakSet()
};
runInNewContext([
  section('  function persistSession(', '  function saveJournalField('),
  section('  function setCount(', '  function repCount('),
  section('  function undoSnap(', '  function undoBar('),
  section('  function restoreWorkoutSnapshot(', '  function postSetType('),
  section('  function saveExerciseNote(', "  document.addEventListener('change'"),
  section('  function clearWorkoutUndo(', '  function askFinish('),
  "function action(a){var b={dataset:{j:'0'}},s=cur(),i=0;if(false){}",
  section("    else if (a === 'tech-change')","    else if (a === 'ex-tools')"),
  section("    else if (a === 'delset')","    else if (a === 'delex')"),'}',
  "function summary(s,before,errorLine,discard){",
  section('    function saveSummary(', "    Array.prototype.forEach.call(o.querySelectorAll('.rpe button')"),
  "return saveSummary(before,'failed');}"
].join('\n'),ctx);

ctx.setOptions.set(ex(),{type:'w'});
ctx.setPanels.add(ex());
const original=JSON.stringify(cur());
for(const action of ['tech-change','delset']){
  ctx.action(action);
  assert.equal(JSON.stringify(cur()),original);
  assert.equal(ui.undo,prior);
  assert.equal(ctx.setOptions.get(ex()).type,'w');
  assert.ok(ctx.setPanels.has(ex()));
}
const hint={}, field={value:'keep',dataset:{note:'0'},parentElement:{querySelector:()=>hint}};
ctx.saveExerciseNote(field,false);
assert.equal(ex().note,undefined);
assert.match(hint.textContent,/Не сохранено/);
writable=true;
ctx.saveExerciseNote(field,true);
assert.equal(ex().note,'keep');
assert.equal(JSON.parse(ui.undo.json).exercises[0].note,'keep');

const before={...cur(),dur:14},errorLine={},discard={};
writable=false;
Object.assign(cur(),{dur:25,rpe:5,note:'test'});
assert.equal(ctx.summary(cur(),before,errorLine,discard),false);
assert.deepEqual({...cur()},before);
assert.equal(discard.hidden,false);
assert.equal(ui.undo,prior);
writable=true;
Object.assign(cur(),{dur:25,rpe:5,note:'test'});
assert.equal(ctx.summary(cur(),before,errorLine,discard),true);
assert.equal(cur().rpe,5);
assert.equal(ui.undo,null);
assert.equal(discard.hidden,true);

// Use the dialog's real button handlers, including the close and retry paths.
const rows=[{dataset:{v:'5'},setAttribute(k,v){this[k]=v;}}];
const fields={'fin-note':{value:'edited'},'fin-min':{value:'35'},'fin-error':{},'fin-cancel':{},'fin-x':{}};
let closed=false;
ctx.document={getElementById:id=>fields[id]};
ctx.o={querySelector:s=>fields[s.slice(1)],querySelectorAll:()=>rows,remove(){closed=true;}};
ctx.s=cur();
runInNewContext(section("    var errorLine=o.querySelector('#fin-error')","    document.getElementById('fin-x').focus"),ctx);
writable=false;
rows[0].onclick();
assert.equal(ctx.s.rpe,5);
fields['fin-x'].onclick();
assert.equal(closed,false);
assert.equal(ctx.s.dur,25);
assert.equal(ctx.s.note,'test');
assert.equal(fields['fin-note'].value,'edited');
assert.equal(fields['fin-error'].hidden,false);
fields['fin-cancel'].onclick();
assert.equal(closed,true);
assert.equal(cur().note,'test');
closed=false;
writable=true;
rows[0].onclick();
assert.equal(ctx.s.rpe,undefined);
assert.equal(rows[0]['aria-pressed'],'false');
fields['fin-x'].onclick();
assert.equal(closed,true);
assert.equal(cur().note,'edited');
assert.equal(cur().dur,35);

ctx.action('tech-change');
field.value='';
ctx.saveExerciseNote(field,true);
assert.equal(ex().note,undefined);
assert.equal(JSON.parse(ui.undo.json).exercises[0].note,undefined);
console.log('Workout storage: rollback, pending options, note retention and summary retry passed.');

const tomorrow='2026-01-04';
state.plan={days:{},week:Array(7).fill('rest')};
state.sessions={};
state.prog={id:'example'};
ui.undo=prior;
Object.assign(ctx,{
  wIdx:()=>0,progDayType:()=>null,lineCtx:()=>'',todayStr:()=>date,DATE_RE:/^\d{4}-\d\d-\d\d$/,
  document:{getElementById:()=>({value:tomorrow})},journeyCanMove:()=>true,journeySlot:()=>({wi:0}),
  progAt:()=>null,progEnd:()=>null
});
runInNewContext([
  section('  function saveJournalField(', '  function persistCal('),
  section('  function defaultPlan()', '  function cleanGoals('),
  section('  function dayType(', '  function weekDates('),
  section('  function stageTraining(', '  function revealWorkoutEntry('),
  section('  function moveJourney()', '  function exerciseRail(')
].join('\n'),ctx);

writable=false;
assert.equal(ctx.addExerciseDirect('Жим'),null);
assert.equal(cur(),undefined);
assert.equal(ctx.dayType(date),'rest');
assert.equal(ui.undo,prior);
writable=true;
assert.equal(ctx.addExerciseDirect('Жим'),ex());
assert.equal(ctx.dayType(date),'train');
assert.equal(ui.undo.planDay,null);
assert.equal(ui.undo.json,null);

const pending=ui.undo, snapshot=JSON.stringify(state);
writable=false;
assert.equal(ctx.addExerciseDirect('Тяга'),null);
assert.equal(JSON.stringify(state),snapshot);
assert.equal(ui.undo,pending);
ctx.moveJourney();
assert.equal(JSON.stringify(state),snapshot);
assert.equal(ui.undo,pending);
writable=true;
ctx.moveJourney();
assert.equal(ctx.dayType(date),'rest');
assert.equal(ctx.dayType(tomorrow),'train');
assert.equal(state.sessions[tomorrow].exercises[0].name,'Жим');
assert.equal(state.prog.moves[tomorrow],date);
assert.equal(ui.undo,null);
console.log('Workout schedule: failed start, additional exercise, move and retry passed.');
