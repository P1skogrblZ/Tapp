import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {makeService} from './server.mjs';

function phone(name,version=1) {
  return {
    endpoint:'https://fcm.googleapis.com/fcm/send/'+name,
    keys:{auth:Buffer.alloc(16,version).toString('base64url'),p256dh:Buffer.alloc(65,version).toString('base64url')}
  };
}

// Use the real HTTP handler and an in-memory database without opening sockets.
function fixture(t,send) {
  const {server,tick,origin}=makeService({
    TAPP_DB:':memory:',PUSH_PUBLIC:'test',PUSH_PRIVATE:'test',PUSH_CONTACT:'mailto:test@example.org'
  },send);
  t.after(()=>server.close());
  const request=async body=>{
    const req=Object.assign(Readable.from([JSON.stringify(body)]),{
      url:'/api/spirit/reminder',method:'POST',headers:{origin,'content-type':'application/json'}
    });
    const res={writeHead(status){this.status=status;},end(bytes){this.body=bytes;}};
    await server.listeners('request')[0](req,res);
    assert.equal(res.status,200);
    return JSON.parse(res.body);
  };
  return {request,at:stamp=>tick(new Date(stamp))};
}

test('changing only the time zone during dispatch respects new quiet hours and leaves the slot available',async t=>{
  const phones=[phone('one'),phone('two')],received=[];
  const rule={zone:'Europe/Moscow',at:'08:00',quiet:['22:00','08:00']};
  let moved;
  const {request,at}=fixture(t,async sub=>{
    received.push(sub.endpoint);
    if(received.length===1){
      moved=phones.find(p=>p.endpoint!==sub.endpoint);
      await request({...rule,sub:moved,zone:'UTC'});
    }
  });
  for(const sub of phones) await request({...rule,sub});
  await at('2026-01-05T05:00Z');
  assert.equal(received.length,1,'05:00 on the second phone is inside quiet hours');
  await at('2026-01-05T08:00Z');
  assert.equal(received.length,2);
  assert.equal(received[1],moved.endpoint);
});

test('a queued reminder uses fresh keys or leaves the slot available for the next tick',async t=>{
  const phones=[phone('left'),phone('right')],received=[];
  const rule={zone:'UTC',at:'09:00'};
  let replacement;
  const {request,at}=fixture(t,async sub=>{
    received.push(sub.keys.auth);
    if(received.length===1){
      replacement={...phones.find(p=>p.endpoint!==sub.endpoint),keys:phone('new',2).keys};
      await request({...rule,sub:replacement});
    }
  });
  for(const sub of phones) await request({...rule,sub});
  await at('2026-01-05T09:00:00Z');
  await at('2026-01-05T09:00:30Z');
  assert.deepEqual(received,[phones[0].keys.auth,replacement.keys.auth]);
});

test('late expiry of old keys cannot remove the replacement subscription',async t=>{
  const old=phone('renew'),fresh=phone('renew',2),received=[];
  const rule={zone:'UTC',at:'18:00',second:'19:00'};
  const {request,at}=fixture(t,async sub=>{
    received.push(sub.keys.auth);
    if(sub.keys.auth===old.keys.auth){
      await request({...rule,sub:fresh});
      throw Object.assign(new Error('expired'),{statusCode:410});
    }
  });
  await request({...rule,sub:old});
  await at('2026-01-05T18:00Z');
  await at('2026-01-05T19:00Z');
  assert.deepEqual(received,[old.keys.auth,fresh.keys.auth]);
});
