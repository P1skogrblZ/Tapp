import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const env={state:{sessions:{},plan:{days:{}}},PD:{},PROG_TYPE:{},DATE_RE:/^\d{4}-\d{2}-\d{2}$/,
  todayStr:()=>1,addDays:(day,n)=>day+n,dayDiff:(a,b)=>b-a,wIdx:day=>(day-1)%7,weekStart:()=>1};
for(const [start,stop] of [
  ['var spiritFocusNames=', '  PROG_DB.programs.forEach('],
  ['function spiritSlotFree(', 'function spiritSessionView('],
  ['function progType(', 'function progSorted('],
  ['function progPattern(', 'function progDayType('],
  ['function parseReps(', 'function progSlotName('],
  ['function progExList(', 'function rmRound('],
  ['function cleanProg(', 'function cleanExPlan('],
  ['var MM_RULES =', 'function musclesFor(']
]){
  const i=html.indexOf(start),j=html.indexOf(stop,i);
  assert.ok(i>=0 && j>i,start);
  runInNewContext(html.slice(i,j),env);
}
let count=0;
for(let mask=1;mask<128;mask++){
  const days=Array.from({length:7},(_,i)=>i).filter(i=>mask&(1<<i));
  const ok=days.length<=3 && days.every(day=>!days.includes((day+1)%7));
  assert.equal(env.spacedDays(days),ok);
  if(!ok) continue;
  for(let focus=0;focus<6;focus++)for(let gear=0;gear<3;gear++)for(let level=0;level<2;level++){
    const draft={picks:[focus,gear,level],days};
    const {p,start}=env.spiritSchedule(draft);
    assert.ok(p&&env.progCanStart(p));
    assert.equal(start,days[0]+1);
    const act={id:p.id,start,subs:{}};
    const restored=env.cleanProg({...act,start:'2026-12-28'});
    assert.equal(restored.id,p.id);
    assert.equal(env.cleanSessTag({id:p.id,s:restored.start,w:1,d:0}).id,p.id);
    assert.equal(env.progAt(act,start-1),null);
    assert.equal(env.progAt(act,start+28),null);
    for(let i=0;i<28;i++){
      const slot=env.progAt(act,start+i);
      assert.equal(slot.wi,days.indexOf(env.wIdx(start+i)));
      assert.equal(slot.w,1+Math.floor(i/7));
    }
    for(const [wi,w] of p.workouts.entries()){
      const list=env.progExList(act,p,wi,1);
      assert.equal(list.length,w.exercises.length);
      assert.equal(new Set(list.map(e=>e.name)).size,list.length);
      for(const ex of list){
        assert.ok(env.guessMuscles(ex.name).p.length,ex.name);
        assert.equal(ex.plan.n,level+1);
        assert.equal(ex.plan.lo,8);
        assert.equal(ex.plan.hi,12);
        if(gear===2) assert.doesNotMatch(ex.name,/гантел|блок|тренажёр/);
      }
    }
    count++;
  }
}
assert.equal(count,1008);
for(const id of ['__proto__','constructor','sp1-000-06','sp1-012-0','sp1-011-022','sp1-010-01','sp1-100-052','sp1-300-0<img>'])
  assert.equal(env.knownProgram(id),null);
const sample={days:[0,2,4],picks:[1,0,1]};
env.state.sessions[1]={exercises:[{name:'Жим'}]};
env.state.plan.days[3]='rest';
assert.equal(env.spiritSchedule(sample).start,5);
assert.equal(env.spiritSchedule({...sample,later:true}).start,8);
env.state.sessions[15]={exercises:[{name:'Тяга'}]};
assert.equal(env.spiritSchedule(sample),null);
console.log('PASS',count,'programs, calendar, muscle mappings, import validation and conflicts');
