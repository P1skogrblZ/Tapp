import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeRecognizer} from './recognizer.mjs';
import {makeService} from '../server.mjs';

test('real multilingual model: withheld questions, HTTP and no external chat provider',async t=>{
  const recognize=await makeRecognizer(process.env.TAPP_MODEL_DIR);
  const dataset=async name=>JSON.parse(await readFile(new URL('../intent-'+name+'.json',import.meta.url),'utf8'));
  const train=await dataset('examples'), questions=await dataset('holdout');
  const normal=q=>q.toLowerCase().replace(/ё/g,'е').replace(/[^а-я0-9]/g,'');
  const seen=new Set(Object.values(train).flat().map(normal));
  let testCount=0,answered=0,correct=0,shortlist=0,unrelated=0,abstained=0;
  for(const [topic,values] of Object.entries(questions)){
    for(const text of values){
      assert.ok(!seen.has(normal(text)),text);
      const {intent,suggest=[]}=await recognize(text);
      if(topic==='unknown'){
        unrelated++;
        if(intent==='unknown')abstained++;
      } else {
        testCount++;
        if(intent!=='unknown')answered++;
        if(intent===topic)correct++;
        if(suggest.includes(topic))shortlist++;
      }
      if(intent!=='unknown' && intent!==topic) t.diagnostic(topic+' -> '+intent+' '+text);
    }
  }
  t.diagnostic(JSON.stringify({testCount,answered,correct,shortlist,unrelated,abstained}));
  assert.ok(answered>0 && correct/answered>=.90);
  assert.ok((correct+shortlist)/testCount>=.70);
  assert.equal(abstained,unrelated);
  const {server,origin}=makeService({},undefined,recognize);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const root='http://127.0.0.1:'+server.address().port;
  const html=await (await fetch(root)).text();
  assert.match(html,/window.TappServices=.*"semantic":true/);
  const res=await fetch(root+'/api/spirit/ask',{method:'POST',
    headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({text:'Когда опять встречаемся у штанги?'})});
  assert.deepEqual(await res.json(),{intent:'next'});
});
