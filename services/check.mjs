import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {makeService} from './server.mjs';

async function listen(t, server) {
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  return 'http://127.0.0.1:'+server.address().port;
}

test('online opt-in, limited payload and local-time push scheduling',async t=>{
  let request, answer='next';
  const provider=await listen(t,createServer(async(req,res)=>{
    let raw='';
    for await(const part of req.setEncoding('utf8')) raw+=part;
    request=JSON.parse(raw);
    res.end(JSON.stringify({choices:[{message:{content:answer}}]}));
  }));
  const sent=[];
  const {server,tick,origin}=makeService({
    TAPP_DB:':memory:',PUSH_PUBLIC:'public',PUSH_PRIVATE:'private-test',PUSH_CONTACT:'mailto:test@example.org',
    CHAT_URL:provider+'/v1/chat/completions',CHAT_MODEL:'test',CHAT_TOKEN:'private-test'
  },async(...args)=>sent.push(args));
  const root=await listen(t,server);
  const post=(path,body,from=origin)=>fetch(root+'/api/spirit/'+path,{
    method:'POST',headers:{Origin:from,'Content-Type':'application/json'},body:JSON.stringify(body)
  });
  const html=await (await fetch(root)).text();
  assert.match(html,/window.TappServices={"ai":true,"publicKey":"public"}/);
  assert.ok(!html.includes('private-test'));
  assert.equal((await fetch(root+'/services/server.mjs')).status,404);
  const question={text:'Когда следующее занятие?',journal:'local only'};
  assert.equal((await post('ask',question,'https://other.invalid')).status,403);
  assert.equal((await post('ask',{text:' '})).status,400);
  assert.equal(request,undefined);
  assert.deepEqual(await (await post('ask',question)).json(),{intent:'next'});
  assert.equal(request.messages[1].content,question.text);
  assert.ok(!JSON.stringify(request).includes(question.journal));
  answer='unrecognized answer';
  assert.deepEqual(await (await post('ask',question)).json(),{intent:'unknown'});

  const sub={endpoint:'https://fcm.googleapis.com/fcm/send/testing',
    keys:{auth:Buffer.alloc(16).toString('base64url'),p256dh:Buffer.alloc(65).toString('base64url')}};
  const prefs={sub,zone:'Europe/Moscow',at:'19:00'};
  assert.equal((await post('reminder',{...prefs,at:'30:00'})).status,400);
  assert.equal((await post('reminder',{...prefs,zone:'unknown'})).status,400);
  assert.equal((await post('reminder',prefs)).status,200);
  await tick(new Date('2026-12-24T15:59:00Z'));
  assert.equal(sent.length,0);
  await tick(new Date('2026-12-24T16:00:00Z'));
  await tick(new Date('2026-12-24T16:00:30Z'));
  assert.equal(sent.length,1);
  assert.equal(sent[0][1],'diary');
  assert.equal((await post('reminder',{sub,at:null})).status,200);
  await tick(new Date('2026-12-25T16:00:00Z'));
  assert.equal(sent.length,1);
});

test('static mode has no provider or push',async t=>{
  const {server,origin}=makeService({});
  const root=await listen(t,server);
  assert.match(await (await fetch(root)).text(),/window.TappServices={"ai":false,"publicKey":""}/);
  const r=await fetch(root+'/api/spirit/ask',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'});
  assert.equal(r.status,404);
});
