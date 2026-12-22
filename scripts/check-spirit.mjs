import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const ctx={window:{},atob,state:{goals:{}},fmtInt:String};
runInNewContext(read('data/spirit.js'),ctx);
for (const [q,label] of Object.entries({
  'как прошла неделя':'week','когда тренировка':'next','что было вчера':'last',
  'дай мотивацию':'motivate','нагрузка на мышцы':'muscles','мои рекорды':'records',
  'питание':'food','сегодня':'today','погода в москве':'','':''
})) assert.equal(ctx.window.spiritIntent(q),label,q);

const html=read('index.html');
for(const [start,end] of [['  function proteinGoal()', '  function protLevel('],
  ['  var MM = [','  var MM_RULES'],['  var MOTION = {','  function motionCue(']]){
  const first=html.indexOf(start),last=html.indexOf(end,first);
  assert.ok(first>0 && last>first,start);
  runInNewContext(html.slice(first,last),ctx);
}
assert.deepEqual(Object.keys(ctx.MOTION).sort(),Array.from(ctx.MM_IDS).sort());
for(const cue of Object.values(ctx.MOTION))assert.ok(cue.length===4 && cue.every(Boolean));
assert.equal(ctx.proteinGoal(),0);
ctx.state.goals.protein=111;
assert.equal(ctx.proteinGoal(),111);
const base={age:30,sex:'m',h:180};
assert.equal(ctx.estimateRestingEnergy(base,80),1780);
assert.equal(ctx.estimateRestingEnergy({...base,sex:'f'},80),1614);
for(const age of [undefined,18,79])assert.equal(ctx.estimateRestingEnergy({...base,age},80),null);
assert.equal(ctx.estimateRestingEnergy({...base,sex:''},80),null);
assert.equal(ctx.macroCheck({k:3000,p:150,f:65,c:''}),'');
assert.match(ctx.macroCheck({k:3000,p:'149,8',f:65,c:530}),/305 ккал больше/);
assert.equal(ctx.macroCheck({k:3305,p:150,f:65,c:530}),'');
assert.match(ctx.macroCheck({k:3000,p:150,f:65,c:530}),/305 ккал больше/);
console.log('PASS offline topics, movement references and nutrition calculations');
