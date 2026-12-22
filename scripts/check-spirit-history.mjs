import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const env={state:{sessions:{}},sortedDates:()=>Object.keys(env.state.sessions).sort((a,b)=>a-b).map(Number),
  ctxOf:e=>e.ctx||'',addDays:(date,n)=>date+n,todayStr:()=>100,exerciseLabel:s=>s,
  spiritMode:'quiet',bwOn:()=>true,fmtShort:String,pl:(n,a,b,c)=>n===1?a:n<5?b:c};
const start=html.indexOf('  function spiritHistory('),end=html.indexOf('  function spiritComparison(',start);
assert.ok(start>0&&end>start);
runInNewContext(html.slice(start,end),env);
const add=(date,sets,ctx='')=>{
  const session=env.state.sessions[date]??={exercises:[]};
  const ex={name:'Подтягивания',sets,ctx,warm:[{kg:10,reps:42}]};
  session.exercises.push(ex);
  return ex;
};
assert.equal(env.spiritMilestone('path').date,'');
add(1,[{kg:10,reps:8}]);
add(10,[{kg:10,reps:6}]);
add(11,[{kg:20,reps:4}]);
add(11,[{kg:10,reps:12}],'Другая техника');
add(90,[{kg:10,reps:14,d:1},{kg:10,reps:13,pain:1}]);
add(95,[]);
const now=add(100,[{kg:10,reps:9},{kg:10,reps:11},{kg:10,reps:9}]);
add(101,[{kg:10,reps:22}]);
const h=env.spiritHistory(100);
assert.equal(h.days,3);
assert.equal(h.top.count,3);
assert.equal(h.latest,100);
assert.equal(h.comparison.before.date,1);
assert.equal(h.comparison.before.reps,8);
assert.equal(h.comparison.now.reps,11);
assert.equal(h.comparison.now.ex,now);
assert.match(env.spiritMilestone('path').text,/\+10 кг.*на 3 повтора/);
now.sets=[{kg:10,reps:8}];
assert.equal(env.spiritHistory(100).comparison,null);
assert.equal(env.spiritMilestone('frequent').date,100);
delete env.state.sessions[100];
assert.equal(env.spiritMilestone('path').date,90);
assert.equal(env.spiritHistory(100).top.count,2);
console.log('PASS diary memory, same load and context, distinct dates, best set, exclusions and edits');
