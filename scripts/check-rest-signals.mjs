import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
function section(from,to){
  const first=html.indexOf(from),last=html.indexOf(to,first+1);
  assert.ok(first>0 && last>first,from);
  return html.slice(first,last);
}
const code=[
  section('  var REST_KEY =','  function restEl('),
  section('  function restStop()', '  function tonFields('),
  section('  function buzz()', '  function saveExerciseNote('),
  section('  function adjustRest(', '  function cycleRest(')
].join('\n');
function app(store=new Map()){
  let now=500000;
  const nodes={},signals=[],messages=[];
  const node=id=>nodes[id]||= {hidden:false,style:{},setAttribute(){},classList:{add(){},remove(){},toggle(){}},querySelector:node};
  const ctx={
    RESTEND_KEY:'timer',Date:{now:()=>now},setTimeout:()=>7,clearTimeout(){},setInterval:()=>3,clearInterval(){},
    document:{hidden:false,getElementById:node,addEventListener(){}},
    navigator:{vibrate(pattern){signals.push(JSON.stringify(pattern));return true;}},
    localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},
    restEl:()=>node('rest'),pad:n=>String(n).padStart(2,'0'),state:{exset:{Жим:{rest:600}}},
    progRestFor:(_,s)=>s,render(){},appear(){},setMsg:t=>messages.push(t)
  };
  runInNewContext(code,ctx);
  return {ctx,signals,node,messages,store,advance(ms){now+=ms;ctx.restTick();}};
}
test('visible expiry, one pulse and a real 15-second extension after expiry',()=>{
  const {ctx,signals,node,advance}=app();
  ctx.startRest('Жим');
  advance(600000);
  advance(250);
  assert.deepEqual(signals,['[220,110,220]']);
  assert.equal(node('pad-rest').textContent,'Отдых окончен');
  assert.equal(node('[data-act="restadd"][data-n="-15"]').disabled,true);
  ctx.adjustRest(-15);
  assert.equal(ctx.rest.done,true);
  ctx.adjustRest(15);
  assert.equal(ctx.rest.total,15000);
  assert.equal(node('pad-rest').textContent,'');
  assert.equal(node('rest-t').textContent,'0:15');
  advance(15000);
  ctx.adjustRest(0);
  assert.equal(ctx.rest.total,600000);
  assert.equal(node('rest-t').textContent,'10:00');
  ctx.restStop();
  assert.equal(node('rest').hidden,true);
  assert.equal(node('pad-rest').textContent,'');
});
test('resume an extended interval, including a paused one, with the original duration',()=>{
  for(const paused of [false,true]){
    const {ctx,store}=app();
    ctx.startRest('Жим');
    if(paused)ctx.adjustRest(0);
    ctx.adjustRest(15);
    const fresh=app(store);
    fresh.ctx.resumeRest();
    assert.equal(fresh.ctx.rest.total,615000);
    assert.equal(fresh.ctx.rest.base,600000);
    assert.equal(fresh.ctx.rest.paused,paused);
    assert.equal(fresh.node('rest-t').textContent,'10:15');
    assert.equal(!!fresh.ctx.rest.iv,!paused);
  }
  for(const invalid of [{end:500001,total:-1},{end:'500001',total:30},{total:45,paused:true,remaining:50},{end:499900,total:7000}]){
    const {ctx,store}=app(new Map([['timer',JSON.stringify(invalid)]]));
    ctx.resumeRest();
    assert.equal(ctx.rest.iv,0);
    assert.equal(store.has('timer'),false);
  }
});
test('short and end-of-rest feedback are independent and failed previews are explained',()=>{
  const {ctx,signals,messages,advance,node}=app();
  ctx.fxToggle('h');ctx.fxToggle('v');
  ctx.startRest();
  ctx.adjustRest(15);
  advance(110000);
  assert.equal(node('pad-rest').textContent,'Отдых окончен');
  assert.deepEqual(signals,[]);
  ctx.fxToggle('v');ctx.touchSignal(6);
  assert.deepEqual(signals,['[220,110,220]']);
  ctx.fxToggle('h');
  assert.deepEqual(signals,['[220,110,220]','12']);
  ctx.navigator.vibrate=()=>false;
  ctx.fxToggle('h');ctx.fxToggle('h');
  assert.match(messages.at(-1),/не включил вибрацию/);
  ctx.localStorage.setItem=()=>{throw Error('quota');};
  ctx.fxToggle('h');
  assert.match(messages.at(-1),/Не удалось сохранить/);
  assert.equal(ctx.fxOn('h'),true);
});
