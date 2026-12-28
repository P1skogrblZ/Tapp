import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const env={window:{},atob};
runInNewContext(read('data/spirit.js'),env);
const held=JSON.parse(read('services/intent-holdout.json'));
const train=JSON.parse(read('services/intent-examples.json'));
const norm=q=>q.toLowerCase().replace(/ё/g,'е').replace(/[^а-я0-9]/g,'');
const seen=new Set();
for(const data of [train,held]){
  for(const text of Object.values(data).flat()){
    assert.ok(!seen.has(norm(text)),text);
    seen.add(norm(text));
  }
}
let right=0,wrong=0,skipped=0,unrelated=0;
for(const [id,questions] of Object.entries(held)){
  for(const text of questions){
    const intent=env.window.spiritIntent(text);
    assert.ok(!intent || (intent!=='unknown' && Object.hasOwn(held,intent)));
    if(id==='unknown'){if(intent)unrelated++;continue;}
    if(!intent)skipped++;
    else if(id===intent)right++;
    else wrong++;
  }
}
assert.ok(right>=40 && wrong<=2 && unrelated<=1);
console.log('PASS offline classifier', {right,wrong,skipped,unrelated});
