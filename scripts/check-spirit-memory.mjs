import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const storage=new Map();
const elements={};
const node=key=>elements[key]??={focus(){}};
function launch(){
  const env={
    localStorage:{
      getItem:k=>storage.get(k)??null,
      setItem:(k,v)=>storage.set(k,v),
      removeItem:k=>storage.delete(k)
    },
    spiritPanel:{querySelector:node,querySelectorAll:()=>[]},
    ic:()=>'',showSpiritTopic(){},setMsg:s=>{env.error=s;}
  };
  function load(start,stop){
    const a=html.indexOf('  '+start),b=html.indexOf('  '+stop,a);
    assert.ok(a>0 && b>a,start);
    runInNewContext(html.slice(a,b),env);
  }
  load('var spiritTopics=','function spiritHistory(');
  load('var spiritIcons=','function spiritSettingsView(');
  load('function spiritPrompts(','function findSpiritExercise(');
  load('function askSpiritTopic(','function showSpiritTopic(');
  env.spiritTurns=[{}];
  return env;
}
let app=launch();
const key=app.spiritInterestKey;
const pref=JSON.stringify({style:'story',pin:'week',layout:'voice'});
storage.set(app.spiritPref,pref);
app.askSpiritTopic('records','мой вопрос');
assert.equal(storage.has(key),false);
app.setSpiritInterests('on');
for(const topic of ['','__proto__','constructor','meal:0','exercise:личная запись','muscle:abc',null,['week']]){
  app.askSpiritTopic(topic,'личный вопрос');
}
assert.equal(storage.get(key),'[]');
app.askSpiritTopic('records','мой рекорд?');
app.spiritPrompts('today');
assert.doesNotMatch(node('.sp-suggest').innerHTML,/records/);
app.askSpiritTopic('records','мой рекорд?');
app.askSpiritTopic('week','отчёт');
app.askSpiritTopic('week','отчёт');
assert.equal(storage.get(key),'["records","records","week","week"]');
app=launch();
assert.match(app.spiritInterestControls(),/За неделю × 2 · Рекорды × 2/);
app.spiritPrompts('today');
const topics=key=>Array.from(node(key).innerHTML.matchAll(/data-topic="([^"]+)"/g),m=>m[1]);
for(const bar of ['.sp-suggest','.sp-quick']){
  const ids=topics(bar);
  assert.deepEqual(ids.slice(0,2),['week','records']);
  assert.equal(new Set(ids).size,ids.length);
}
app.spiritTopic='week';
app.spiritPrompts('week');
assert.equal(topics('.sp-suggest')[0],'records');
app.spiritTurns.push({});
app.spiritPrompts('week');
assert.equal(topics('.sp-suggest')[0],'previousWeek');
for(let i=0;i<35;i++)app.spiritLearn('stats');
assert.equal(storage.get(key),JSON.stringify(Array(32).fill('stats')));
app.setSpiritInterests('clear');
assert.equal(storage.get(key),'[]');
assert.doesNotMatch(node('.sp-quick').innerHTML,/stats/);
app.spiritLearn('awards');
assert.equal(storage.get(key),'["awards"]');
app.setSpiritInterests('off');
app.spiritLearn('today');
assert.equal(storage.has(key),false);
assert.equal(storage.get(app.spiritPref),pref);
console.log('PASS opt-in, fixed IDs only, persistence, quick questions, expiry, clearing and independent preferences');

for(const corrupt of ['{','true','["<img>"]','["__proto__"]',JSON.stringify(Array(33).fill('week'))]){
  storage.set(key,corrupt);
  assert.equal(app.spiritInterests(),null);
  assert.doesNotMatch(app.spiritInterestControls(),/<img>|__proto__/);
}
app.localStorage.getItem=app.localStorage.setItem=()=>{throw Error('disabled');};
assert.equal(app.spiritInterests(),null);
app.setSpiritInterests('on');
assert.match(node('[data-memory-status]').textContent,/Не удалось/);
assert.equal(storage.get(app.spiritPref),pref);
console.log('PASS malformed and unavailable local storage');
