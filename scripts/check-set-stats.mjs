import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
function section(a,b) {
  const pos=html.indexOf(a), end=html.indexOf(b,pos+1);
  assert.ok(pos>0 && end>pos,a);
  return html.slice(pos,end);
}
const today='2026-03-26';
const entry=(n,kg=1)=>({exercises:[{sets:Array.from({length:n},()=>({kg,reps:1})),warm:[{kg:100,reps:80}]}]});
function fixture() {
  const e={ui:{date:today},state:{sessions:{},plan:{days:{},week:Array(7).fill('train')},cal:{}},
    renderMemo:null,todayStr:()=>today,progDayType:()=>null,proteinGoal:()=>0,
    cur:()=>e.state.sessions[e.ui.date],exTon:(name,sets)=>sets.reduce((n,s)=>n+s.kg*s.reps,0)};
  runInNewContext([
    ...['pd','pad','dstr','weekStart','wIdx','setCount'].map(k=>section('  function '+k+'(','\n')),
    section('  function sortedDates(', '  function exVolume('),
    section('  function sessionVolume(', '  function exerciseVolumeInfo('),
    section('  function dayType(', '  function weekDates('),
    section('  var RANKS =','  // The first step is a bonus pin')
  ].join('\n'),e);
  return e;
}
// Compare the notification and XP delta against the full profile after each write.
function check(e,kg=1) {
  const first=!e.setCount(e.cur()), before=e.earnedIds(), prev=e.totalXP();
  const a=e.beforeSet(first);
  e.cur().exercises[0].sets.push({kg,reps:1});
  const b=e.afterSet(a);
  assert.equal(b.xp,e.totalXP());
  assert.equal(b.xp-prev,first?30:10);
  assert.equal(b.level,e.lvInfo(b.xp).l);
  assert.equal(b.award?.id,e.earnedIds().find(id=>!before.includes(id)));
  if(first) assert.deepEqual({...a.next},{...e.streakInfo()});
  return b;
}
test('A backdated set joins two streaks. Undo, plan changes and replacement do not reuse totals',()=>{
  const e=fixture();
  for(let i=0;i<8;i++) e.state.sessions[e.addDays(today,-i)]=entry(i===4?0:1);
  e.ui.date=e.addDays(today,-4);
  const old=structuredClone(e.state);
  assert.equal(e.streakInfo().n,4);
  const b=check(e);
  assert.equal(b.n,8);
  assert.equal(b.award.id,'s7');
  e.state=old;
  e.state.plan.days[e.ui.date]='rest';
  assert.equal(e.streakInfo().n,7);
  check(e);
  e.state.sessions={[today]:entry(0)};
  e.ui.date=today;
  assert.equal(check(e).award.id,'first');
  for(const n of [49,249,999]) {
    e.state.sessions[today]=entry(n);
    assert.equal(check(e).award.id,'set'+(n+1));
  }
});
test('Volume and perfect weeks unlock once, including retroactive and future entries',()=>{
  const e=fixture();
  e.state.sessions[today]=entry(1,4900);
  assert.equal(check(e,100).award.id,'ton');
  e.ui.date=e.addDays(today,-8);
  e.state.sessions[e.ui.date]=entry(1,4900);
  assert.equal(check(e,100).award,undefined);
  e.state.plan.week.fill('rest');
  e.state.sessions={[today]:entry(0),[e.addDays(today,-8)]:entry(1)};
  e.state.plan.days[e.ui.date]='train';
  e.ui.date=today;
  assert.equal(check(e).award,undefined);
  e.ui.date=e.addDays(today,5);
  e.state.sessions[e.ui.date]=entry(0);
  assert.equal(check(e).days,2);
  e.state.sessions={[today]:entry(0),[e.addDays(today,-8)]:entry(1)};
  e.state.plan.days={[today]:'train',[e.addDays(today,-9)]:'train'};
  e.ui.date=today;
  assert.equal(check(e).award.id,'week');
});
test('Only one XP pass, no history of awards or streaks for additional working sets',()=>{
  const e=fixture();
  for(let i=0;i<600;i++)e.state.sessions[e.addDays(today,-2*i)]=entry(24);
  let volumes=0,xp=0;
  const volume=e.sessionVolume, total=e.totalXP;
  e.sessionVolume=(s,d)=>{volumes++;return volume(s,d);};
  e.totalXP=a=>{xp++;return total(a);};
  e.streakInfo=e.allStats=e.perfectWeek=()=>assert.fail('unexpected history scan');
  const a=e.beforeSet(false);
  e.cur().exercises[0].sets.push({kg:10,reps:5});
  const b=e.afterSet(a);
  assert.equal(b.sets,14401);
  assert.equal(b.xp,156010);
  assert.equal(xp,1);
  assert.equal(volumes,2);
});
