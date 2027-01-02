import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
function section(start, end) {
  const a = html.indexOf(start), b = html.indexOf(end, a + 1);
  assert.ok(a >= 0 && b > a, start);
  return html.slice(a, b);
}
const code = [
  section('  function sameRecord(', '  function mergeMapRecords('),
  section('  function drivePlan(', '  function dataCard('),
  section('  function driveCancel()', '  function readImport(')
].join('\n');
const first = '2026-01-01', second = '2026-01-02', third = '2026-01-03';
const session = (kg, date = first) => ({date, exercises:[{name:'Press <bar>',sets:[{kg,reps:5}]}]});
const journal = () => ({
  sessions:{[first]: session(20)}, body:[], measurements:[], cal:{}, foodClosed:{}, mealSlots:{},
  mealFavorites:[], plan:{}, goals:{}, foods:[], recipes:[], programs:[], prog:null, mmap:{}, exset:{},
  checkins:{}, cycle:null, cycles:[], prof:{}, pet:{}
});
const kg = s => s.sessions[first].exercises[0].sets[0].kg;
const clone = x => JSON.parse(JSON.stringify(x));

async function setup({local = journal(), remote = journal(), lock = true} = {}) {
  const fields = {'drive-pass': {value:'test-only phrase'}};
  const calls = [], raw = JSON.stringify(local);
  let inTurn = false;
  const drive = {
    configured: () => true,
    async requestToken() { calls.push('token'); return 'fake'; },
    async read() {
      assert.ok(!inTurn); calls.push('read');
      return x.remote && clone(x.remote);
    },
    async decrypt() { return {format:'tapp-drive-state-v1', data:clone(remote), checksum:'mock'}; },
    async encrypt(payload) {
      assert.ok(!inTurn); calls.push('encrypt'); x.onEncrypt?.(); return clone(payload);
    },
    async write(token, fileId, payload) {
      assert.ok(!inTurn); calls.push('write'); x.uploaded = payload; x.fileId = fileId; x.onWrite?.();
    }
  };
  const x = {
    document:{getElementById:id=>fields[id]}, navigator:lock ? {locks:{
      request(key, fn) { assert.equal(key,'trainlog-drive-upload'); return fn(); }
    }} : {}, TappDrive:drive, driveUi:{enabled:true,ready:true},
    state:local, journalRaw:raw, storage:raw, journalConflict:null, noSave:false, saveInfo:{}, LS_KEY:'journal',
    DRIVE_SYNC_TIME_KEY:'time', localStorage:{getItem:key=>key==='journal' ? x.storage : null, setItem(){}},
    stateHasData:()=>true, userName:()=>'', hash:()=>'mock', render(){}, setMsg(msg){x.msg = msg;},
    esc:s=>String(s).replaceAll('<','&lt;'), summary:()=>'', DATE_RE:/^\d{4}-\d\d-\d\d$/,
    remote:remote && {id:'file',modifiedTime:'one',envelope:{v:1}},
    journalTurn(fn) {
      calls.push('turn'); x.onTurn?.(); inTurn = true;
      try { return Promise.resolve(fn()); } finally { inTurn = false; }
    },
    commitJournalCopy(candidate, reason) {
      assert.ok(inTurn); assert.equal(reason,'pre-drive-sync'); calls.push('save');
      if (x.failSave) return false;
      x.state = clone(candidate); return true;
    },
    calls, choose(...values) {values.forEach((v,i)=>{fields['drive-choice-'+i].value=v;});}
  };
  for (const name of ['Measurements','MealSlots','MealFavorites','Plan','Goals','Foods','Recipes','Programs',
    'Prog','Mmap','Exset','Checkins','Cycle','Cycles','Prof','Pet','FoodClosed','SessTag','ExPlan']) x['clean'+name]=v=>v;
  runInNewContext(code, x);
  await x.driveStart();
  assert.ok(x.driveUi.pending, x.driveUi.status);
  x.driveUi.pending.rows.forEach((r,i)=>{
    fields['drive-choice-'+i] = {value:'',focus(){x.focus=i;}};
  });
  return x;
}

{
  const remote = journal();
  remote.sessions[first] = session(55);
  const x = await setup({remote});
  const card = x.driveCard();
  assert.match(card,/20 кг/); assert.match(card,/55 кг/);
  assert.match(card,/Press &lt;bar>/);
  await x.driveCommit();
  assert.equal(x.focus,0);
  assert.deepEqual(x.calls,['token','read']);
  assert.equal(kg(x.state),20);
  x.choose('cloud');
  await x.driveCommit();
  assert.equal(kg(x.state),55);
  assert.deepEqual(x.calls,['token','read','token','read','turn','save']);
  assert.equal(x.driveUi.pending,null);
}
{
  const remote = journal();
  remote.sessions[first] = session(55);
  const x = await setup({remote,lock:false});
  x.choose('local');
  await x.driveCommit();
  assert.equal(kg(x.uploaded.data),20);
  assert.equal(x.fileId,'file');
  assert.deepEqual(x.calls,['token','read','token','encrypt','read','write','turn']);
}
{
  const local = journal(), remote = journal();
  local.sessions[second] = session(33, second);
  remote.sessions[third] = session(45, third);
  remote.body.push({date:third,kg:70});
  const x = await setup({local,remote});
  assert.match(x.driveCard(),/могла быть удалена/);
  x.choose('cloud','local','');
  await x.driveCommit();
  assert.equal(x.focus,2); assert.equal(x.uploaded,undefined);
  x.choose('cloud','local','local'); // honor deletions on either side
  await x.driveCommit();
  assert.deepEqual(x.state, journal()); assert.deepEqual(x.uploaded.data, journal());
}
{
  const local = journal(), remote = journal();
  local.sessions[second] = session(33, second);
  remote.sessions[third] = session(45, third);
  remote.cal[third] = [500]; remote.foodClosed[third] = true;
  const x = await setup({local,remote});
  x.driveKeep('cloud'); x.driveKeep('local');
  await x.driveCommit();
  assert.deepEqual(x.state,x.uploaded.data);
  assert.equal(x.state.foodClosed[third],true);
  assert.equal(Object.keys(x.state.sessions).length,3);
}
{
  const x = await setup();
  assert.equal(x.driveUi.pending.rows.length,0);
  await x.driveCommit();
  assert.deepEqual(x.calls,['token','read','token','read','turn']);
  assert.match(x.driveUi.status,/завершена/);
}
{
  const remote = journal();
  remote.sessions[second] = session(33, second);
  remote.sessions[third] = session(45, third);
  const x = await setup({remote});
  x.choose('local');
  x.driveKeep('cloud');
  await x.driveCommit();
  assert.deepEqual(x.state,x.uploaded.data);
  assert.equal(x.state.sessions[second],undefined,'bulk keep cannot override an explicit deletion');
  assert.ok(x.state.sessions[third]);
}
{
  const x = await setup();
  x.driveCancel();
  await x.driveCommit();
  assert.deepEqual(x.calls,['token','read']);
  assert.equal(x.driveUi.pending,null);
}
for (const mutate of [
  x=>{x.saveInfo.ok=false;}, x=>{x.journalConflict={};},
  x=>{x.noSave=true;}, x=>{x.storage='changed by another tab';}
]) {
  const x = await setup({remote:null});
  mutate(x);
  await x.driveCommit();
  assert.deepEqual(x.calls,['token','read']);
  assert.equal(x.driveUi.pending,null);
}
for (const mutate of [
  x=>{x.remote.modifiedTime='two';}, x=>{x.remote.id='other';},
  x=>{x.remote.envelope.v=2;}, x=>{x.remote=null;}, x=>{x.storage='changed';},
  x=>{x.state.sessions[first]=session(99);}
]) {
  const remote = journal(); remote.sessions[first] = session(55);
  const x = await setup({remote});
  x.choose('local'); x.onEncrypt=()=>mutate(x);
  await x.driveCommit();
  assert.equal(x.uploaded,undefined);
  assert.equal(x.driveUi.pending,null);
  assert.match(x.driveUi.status,/заново/);
  assert.ok(!x.calls.includes('save'));
}
{
  const x=await setup({remote:null});
  x.onEncrypt=()=>{x.remote={id:'appeared'};};
  await x.driveCommit();
  assert.equal(x.uploaded,undefined);
  assert.match(x.driveUi.status,/Drive изменилась/);
}
{
  const x=await setup({remote:null});
  await x.driveCommit();
  assert.equal(x.fileId,null); assert.deepEqual(x.uploaded.data,journal());
}
for (const hook of ['onWrite','onTurn','failSave']) {
  const remote = journal();
  remote.sessions[first] = session(55);
  remote.sessions[second] = session(33,second);
  const x = await setup({remote});
  x.choose('local','cloud');
  if (hook==='failSave') x.failSave=true;
  else x[hook]=()=>{x.storage='changed by another tab';};
  await x.driveCommit();
  assert.ok(x.uploaded);
  assert.deepEqual(x.state,journal());
  assert.equal(x.calls.includes('save'),hook==='failSave');
  assert.match(x.driveUi.status,/отправлена в Drive/);
}
console.log('PASS mock Drive conflict choices, deletions, version checks and local journal races');
