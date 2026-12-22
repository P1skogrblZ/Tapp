import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const env={state:{sessions:{},pet:{}}, exerciseLabel:x=>x, dayType:()=> 'train'};
const extract=fn=>{
  const start=html.indexOf('  function '+fn+'(');
  assert.ok(start>=0,fn);
  const line=html.slice(start,html.indexOf('\n',start)).trimEnd();
  if(line.endsWith('}')) return line;
  return html.slice(start,html.indexOf('\n  }',start)+4);
};
for(const name of ['pad','pd','dstr','addDays','weekStart','weekDates','setCount','plural','pl','spiritWeek','quietDue']){
  runInNewContext(extract(name),env);
}
function exercise(name,n){return {name,sets:Array(n).fill({kg:10,reps:5})};}
const s=env.state.sessions;
s['2025-12-22']={exercises:[exercise('Жим',2)]};
s['2025-12-24']={exercises:[exercise('Тяга',3)]};
s['2025-12-27']={exercises:[exercise('Жим',20)]};
s['2025-12-29']={exercises:[exercise('Жим',4),exercise('Тяга',1)]};
s['2025-12-30']={exercises:[{...exercise('Жим',0),warm:[{kg:20,reps:8}]}]};
s['2025-12-31']={exercises:[{name:'Тяга',sets:[{kg:30,reps:8,d:1,dk:15,dr:7}]}]};
s['2026-01-03']={exercises:[exercise('Жим',20)]};
const week=env.spiritWeek('2025-12-31',false);
assert.deepEqual([...week.totals],[6,5]);
assert.deepEqual([...week.days],[2,2]);
assert.deepEqual(Object.fromEntries(week.reasons),{'Жим':2,'Тяга':-1});
assert.equal(week.rows[5].sets,0);
assert.match(week.message,/На 1 подход больше/);
assert.equal(env.spiritWeek('2026-01-01',false).start,'2025-12-29');
assert.equal(env.spiritWeek('2026-01-01',true).totals[0],25);
assert.equal(env.spiritWeek('2026-01-05',false).totals[0],0);
const pref={at:'18:30'}, time=new Date(2026,0,2,18,30);
assert.equal(env.quietDue(null,time),false);
assert.equal(env.quietDue(pref,time),true);
assert.equal(env.quietDue(pref,new Date(+time-1)),false);
assert.equal(env.quietDue({...pref,skip:'2026-01-02'},time),false);
assert.equal(env.quietDue({...pref,until:+time+1000},time),false);
assert.equal(env.quietDue(pref,new Date(2025,11,30,19)),false);
env.state.pet.pause='2026-01-02';
assert.equal(env.quietDue(pref,time),false);
console.log('PASS weekly comparison, year boundary, future days, quiet timing and pause');
