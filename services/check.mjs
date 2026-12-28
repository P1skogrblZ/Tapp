import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {makeService} from './server.mjs';
import {DatabaseSync} from 'node:sqlite';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {mkdtempSync,unlinkSync,rmdirSync} from 'node:fs';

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

test('weekly insights send only summary data and allow only known conclusions',async t=>{
  let payload,answer='density';
  const provider=await listen(t,createServer(async(req,res)=>{
    let raw='';
    for await(const part of req.setEncoding('utf8'))raw+=part;
    payload=JSON.parse(JSON.parse(raw).messages[1].content);
    res.end(JSON.stringify({choices:[{message:{content:answer}}]}));
  }));
  const {server,origin}=makeService({CHAT_URL:provider,CHAT_MODEL:'fake'});
  const root=await listen(t,server);
  const post=body=>fetch(root+'/api/spirit/week',{method:'POST',
    headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
  const counts={current:[2,0,6],prior:[1,4,0],exercise:'private'};
  for(const current of [[],[1,2],[-1,1,1],[0,0,0],[0,'one',0],[2.5,0,1],Array(9).fill(2)])
    assert.equal((await post({...counts,current})).status,400);
  assert.equal(payload,undefined);
  assert.deepEqual(await (await post({current:[7],prior:[3]})).json(),{focus:null});
  assert.equal(payload,undefined);
  assert.deepEqual(await (await post(counts)).json(),{focus:'density'});
  assert.deepEqual(payload,{now:{total:8,days:2,average:4,peak:6},before:{total:5,days:2,average:2.5,peak:4},added:6,lost:4,shifted:1});
  answer='unsolicited text';
  assert.deepEqual(await (await post(counts)).json(),{focus:null});
});

test('two reminders, weekly mask, midnight, DST repeat, skip and unsubscribe',async t=>{
  const sent=[];
  const {server,tick,origin}=makeService({TAPP_DB:':memory:',PUSH_PUBLIC:'test',PUSH_PRIVATE:'test',PUSH_CONTACT:'mailto:test@example.org'},
    async(sub,body,options)=>sent.push({sub,body,options}));
  const root=await listen(t,server);
  const sub={endpoint:'https://fcm.googleapis.com/fcm/send/testing',
    keys:{auth:Buffer.alloc(16).toString('base64url'),p256dh:Buffer.alloc(65).toString('base64url')}};
  const post=body=>fetch(root+'/api/spirit/reminder',{method:'POST',
    headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({sub,...body})});
  const base={zone:'Europe/Moscow',at:'08:00',second:'21:59',days:[true,false,false,false,false,false,false],quiet:['22:00','08:00']};
  for(const invalid of [{days:[]},{days:Array(7).fill(false)},{days:Array(7).fill(1)},
    {at:'07:59'},{second:'22:00'},{second:'08:00'},{quiet:['08:00','08:00']},{quiet:['07:00','09:00']}]){
    assert.equal((await post({...base,...invalid})).status,400);
  }
  assert.equal((await post(base)).status,200);
  const at=time=>tick(new Date(time+'Z'));
  await Promise.all([at('2025-01-06T05:00:00'),at('2025-01-06T05:00:30')]);
  await at('2025-01-06T18:59:00');
  await at('2025-01-07T05:00:00');
  assert.equal(sent.length,2);
  assert.equal(sent[1].options.TTL,0);
  assert.equal((await post({at:'01:30',zone:'America/New_York'})).status,200);
  await at('2025-11-02T05:30:00');
  await at('2025-11-02T06:30:00');
  assert.equal(sent.length,3);
  assert.equal((await post({at:'00:00',zone:'UTC'})).status,200);
  const skip=await (await post({action:'skip'})).json();
  await at(skip.skip+'T00:00:00');
  assert.equal(sent.length,3);
  await tick(new Date(Date.parse(skip.skip+'T00:00:00Z')+86400000));
  assert.equal(sent.length,4);
  assert.equal((await post({at:null})).status,200);
  await tick(new Date(Date.parse(skip.skip+'T00:00:00Z')+172800000));
  assert.equal(sent.length,4);
});

test('legacy subscriptions retain their time and sent date across migration',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'tapp-check-')),file=join(dir,'legacy.sqlite');
  const db=new DatabaseSync(file);
  db.exec('CREATE TABLE reminders(endpoint TEXT PRIMARY KEY, subscription TEXT, zone TEXT, at TEXT, sent TEXT)');
  db.prepare('INSERT INTO reminders VALUES(?,?,?,?,?)').run('example','{}','UTC','09:00','2025-01-06');
  db.close();
  let deliveries=0;
  try {
    for(let i=0;i<2;i++){
      const {server,tick}=makeService({TAPP_DB:file,PUSH_PUBLIC:'test',PUSH_PRIVATE:'test',PUSH_CONTACT:'mailto:test@example.org'},async()=>{deliveries++;});
      await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
      try {
        await tick(new Date(i?'2025-01-07T09:00Z':'2025-01-06T09:00Z'));
        await tick(new Date('2025-01-07T09:00Z'));
        assert.equal(deliveries,1);
      } finally {await new Promise(resolve=>server.close(resolve));}
    }
  } finally {unlinkSync(file);rmdirSync(dir);}
});

test('explicit delivery test requires a saved subscription and leaves scheduled reminders intact',async t=>{
  const sent=[];
  const {server,tick,origin}=makeService({TAPP_DB:':memory:',PUSH_PUBLIC:'test',PUSH_PRIVATE:'test',PUSH_CONTACT:'mailto:test@example.org'},
    async(sub,body,options)=>{
      if(sub.endpoint.endsWith('/gone')) throw Object.assign(Error(),{statusCode:410});
      sent.push({body,options});
    });
  const root=await listen(t,server);
  const sub={endpoint:'https://fcm.googleapis.com/fcm/send/testing',
    keys:{auth:Buffer.alloc(16).toString('base64url'),p256dh:Buffer.alloc(65).toString('base64url')}};
  const post=body=>fetch(root+'/api/spirit/reminder',{method:'POST',
    headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({sub,...body})});
  const probe={action:'test',id:crypto.randomUUID()};
  const run=async(body={})=>(await (await post({...probe,...body})).json()).test;
  const rule={zone:'UTC',at:'09:00'};
  assert.equal(await run(),'missing');
  assert.equal((await post(rule)).status,200);
  assert.equal((await post({...probe,id:null})).status,400);
  assert.equal(await run({sub:{...sub,keys:{...sub.keys,auth:Buffer.alloc(16,3).toString('base64url')}}}),'missing');
  assert.equal(sent.length,0);
  assert.equal(await run(),'sent');
  assert.equal(sent[0].body,'test:'+probe.id);
  assert.equal(sent[0].options.TTL,0);
  assert.equal(await run(),'wait');
  await tick(new Date('2026-03-16T09:00:00Z'));
  assert.deepEqual(sent.map(s=>s.body),['test:'+probe.id,'diary']);
  const gone={...sub,endpoint:sub.endpoint+'/gone'};
  await post({...rule,sub:gone});
  assert.equal(await run({sub:gone}),'expired');
  assert.equal(await run({sub:gone}),'missing');
  await post({at:null});
  assert.equal(await run(),'missing');
});

test('static mode has no provider or push',async t=>{
  const {server,origin}=makeService({});
  const root=await listen(t,server);
  assert.match(await (await fetch(root)).text(),/window.TappServices={"ai":false,"publicKey":""}/);
  const r=await fetch(root+'/api/spirit/ask',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'});
  assert.equal(r.status,404);
});
