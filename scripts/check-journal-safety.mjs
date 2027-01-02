import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../index.html',import.meta.url),'utf8');
function section(a,b){
  const start=source.indexOf('  function '+a+'('),end=source.indexOf(b,start+1);
  assert.ok(start>0 && end>start,a);
  return source.slice(start,end);
}
const journal=()=>({
  sessions:{'2026-03-01':{date:'2026-03-01',exercises:[
    {name:'Жим',sets:[{kg:25,reps:9}]},{name:'Тяга',sets:[]}
  ]}},
  cal:{},body:[],prof:{h:170},foods:[]
});
const day=j=>j.sessions['2026-03-01'];
const press=j=>day(j).exercises[0];
function create(){
  const env={JSON,LS_KEY:'test',journalInitial:JSON.stringify(journal()),
    journalConflict:null,journalRevision:0,journalInside:true,journalRaw:null,journalData:({ _rev,...state })=>state,
    adoptJournal(x){env.state=x;},journalCollision(x){env.conflict=x;return false;},ui:{},setMsg(){}};
  runInNewContext([
    section('sameRecord','\n'),
    section('reconcileJournal','  function adoptJournal'),
    section('writeJournal','  var recoveryReady='),
    section('suspiciousLoss','  function scheduleSnap')
  ].join('\n'),env);
  return env;
}
test('concurrent appends preserve equal sets, both warm-ups and distinct exercises',()=>{
  const base=journal(),a=journal(),b=journal(),env=create();
  for(const copy of [a,b]){
    press(copy).sets.push({kg:26,reps:8});
    press(copy).warm=[{kg:12,reps:5}];
  }
  day(a).exercises.push({name:'Присед',sets:[]});
  day(b).exercises.push({name:'Бицепс',sets:[]});
  day(a).t0=200;day(b).t0=100;press(a).lastTs=300;press(b).lastTs=400;
  const merged=env.reconcileJournal(base,a,b);
  assert.equal(press(merged).sets.length,3);
  assert.equal(press(merged).warm.length,2);
  assert.equal(day(merged).exercises.length,4);
  assert.equal(day(merged).t0,100);
  assert.equal(press(merged).lastTs,400);
  assert.equal(press(base).sets.length,1);
});
test('independent food, measurement and profile changes survive a stale view',()=>{
  const base=journal(),a=journal(),b=journal(),env=create();
  a.cal.d=[{k:110}];b.cal.d=[{k:220}];
  a.body.push({date:'2026-03-01',kg:82});
  b.body.push({date:'2026-03-02',kg:81});
  a.prof.h=187;b.prof.age=30;
  const merged=env.reconcileJournal(base,a,b);
  assert.equal(merged.cal.d.reduce((n,x)=>n+x.k,0),330);
  assert.equal(merged.body.length,2);
  assert.equal(merged.prof.age,30);
  assert.equal(merged.prof.h,187);
});
test('deleted session and competing set edits never silently overwrite the other tab',()=>{
  const base=journal(),a=journal(),b=journal(),env=create();
  press(a).sets[0].kg=28;press(b).sets[0].kg=30;
  assert.throws(()=>env.reconcileJournal(base,a,b),/conflict/);
  b.sessions={};
  assert.throws(()=>env.reconcileJournal(base,a,b),/conflict/);
  assert.equal(Object.keys(env.reconcileJournal(base,base,b).sessions).length,0);
});
test('revision check blocks stale imports and preserves concurrent additions in a legacy journal',()=>{
  const one=create(),two=create(),a=journal(),b=journal();
  let raw=JSON.stringify(journal());
  for(const e of [one,two]){
    e.journalRaw=raw;
    e.localStorage={getItem:()=>raw,setItem:(k,v)=>{raw=v;}};
  }
  one.journalInside=false;
  assert.equal(one.writeJournal(a,false),false);
  assert.equal(raw,JSON.stringify(journal()));
  one.journalInside=true;
  press(a).sets.push({kg:30,reps:8},{kg:31,reps:7});
  assert.equal(one.writeJournal(a,false),true);
  assert.equal(two.writeJournal(b,true),false);
  assert.equal(JSON.parse(raw)._rev,1);
  press(b).sets.push({kg:32,reps:6});
  assert.equal(two.writeJournal(b,false),true);
  assert.equal(JSON.parse(raw)._rev,2);
  assert.deepEqual(press(JSON.parse(raw)).sets.map(s=>s.kg),[25,30,31,32]);
  raw=null;
  assert.equal(one.writeJournal(a,false),false);
  assert.equal(raw,null);
});
test('large shrink of workouts or nutrition triggers a hold, normal corrections do not',()=>{
  const env=create();
  for(const key of ['sessions','cal','foods','body']){
    const old={json:JSON.stringify({[key]:Array(30).fill({})})};
    assert.equal(env.suspiciousLoss(old,{[key]:[{}]}),true);
    assert.equal(env.suspiciousLoss(old,{[key]:Array(29).fill({})}),false);
  }
});
