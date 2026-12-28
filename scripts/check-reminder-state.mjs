import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import calendar from '../data/calendar.js';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const start=html.indexOf('  function pushAvailable('), end=html.indexOf('  var spiritDraft=null',start);
assert.ok(start>0 && end>start);
const source=html.slice(start,end);
const saved={at:'09:00',second:'18:30',days:[false,true,false,true,false,false,false],quiet:['21:30','07:00']};
const key=Buffer.alloc(65,255);
key[0]=4;

// Keep only the simulated browser storage and push registration across reloads.
function phone(){
  const store=new Map([['trainlog-remind',JSON.stringify(saved)]]);
  const requests=[];
  function subscription(bytes){
    return {
      endpoint:'fixture',
      options:{applicationServerKey:Uint8Array.from(bytes).buffer},
      async unsubscribe(){device.sub=null;return true;}
    };
  }
  const device={sub:subscription(key),requests,offline:false,result:'missing'};
  const worker=new EventTarget();
  worker.getRegistration=async()=>({active:true,pushManager:{
    getSubscription:async()=>device.sub,
    subscribe:async()=>device.sub=subscription(key)
  }});
  device.load=()=>{
    const Notification={permission:'granted',requestPermission:async()=>'granted'};
    const env={
      window:{TappServices:{publicKey:key.toString('base64url')},TappCalendar:calendar,Notification,PushManager:{}},
      Notification,navigator:{serviceWorker:worker,onLine:!device.offline},document:new EventTarget(),
      localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)},
      WDM:['Пн','Вт','Ср','Чт','Пт','Сб','Вс'],esc:String,crypto,atob,btoa,ArrayBuffer,Uint8Array,
      state:{plan:{week:['train','train','rest','rest','rest','rest','rest']}},
      async spiritRequest(route,body){
        requests.push({route,body});
        if(device.offline)throw Error('offline');
        return body.action==='test'?{test:device.result}:{};
      }
    };
    runInNewContext(source,env);
    const fields={},field=k=>fields[k]??={};
    const rule=JSON.parse(JSON.stringify(env.pushPrefs()));
    const form={
      querySelector:field,
      querySelectorAll:selector=>selector==='[data-act=remind-day]'
        ?rule.days.map(pressed=>({getAttribute:()=>String(pressed)})):[],
      open:false
    };
    return {
      rule,
      summary:()=>env.reminderSettings().match(/<summary>(.*?)<\/summary>/)[1],
      async click(name){
        const values={time:rule.at,mode:rule.second?'two':'one',second:rule.second,from:rule.quiet?.[0],to:rule.quiet?.[1]};
        for(const [k,v] of Object.entries(values)) field('#notify-'+k).value=v;
        field('#notify-limits').checked=!!rule.quiet;
        await env.changeReminder('remind-'+name,{closest:()=>form});
        return field('#notify-status').textContent;
      }
    };
  };
  return device;
}

for(const result of ['expired','missing','absent']){
  test('a confirmed '+result+' subscription remains visibly inactive across restart until repaired',async()=>{
    const device=phone();
    if(result==='absent')device.sub=null;
    device.result=result;
    await device.load().click('test');
    assert.equal(device.requests.length,result==='absent'?0:1);
    if(result==='expired')assert.equal(device.sub,null);
    const page=device.load();
    assert.doesNotMatch(page.summary(),/09:00|18:30/);
    assert.deepEqual(page.rule,saved);
    device.offline=true;
    await page.click('on');
    assert.doesNotMatch(device.load().summary(),/09:00|18:30/);
    device.offline=false;
    await page.click('on');
    assert.equal(device.requests.at(-1).body.at,saved.at);
    assert.match(device.load().summary(),/09:00.*18:30/);
    assert.deepEqual(device.load().rule,saved);
  });
}

test('after an application key change the old subscription is not submitted as valid',async()=>{
  const device=phone();
  new Uint8Array(device.sub.options.applicationServerKey)[1]=0;
  const message=await device.load().click('on');
  assert.equal(device.requests.length,0);
  assert.match(message,/отключ|выключ/i);
  assert.deepEqual(device.load().rule,saved);
});

test('quiet hours and changed workout days are committed only after an acknowledged save',async()=>{
  const device=phone(), original=device.sub;
  const page=device.load();
  page.rule.days=[true,true,false,false,false,false,false];
  page.rule.quiet=['18:00','08:00'];
  assert.match(await page.click('on'),/тихие часы/);
  assert.equal(device.requests.length,0);
  page.rule.quiet=['19:00','08:00'];
  device.offline=true;
  for(const action of ['on','test','off']){
    await page.click(action);
    assert.equal(device.sub,original);
    assert.deepEqual(device.load().rule,saved);
    assert.match(device.load().summary(),/09:00.*18:30/);
  }
  device.offline=false;
  await page.click('on');
  const {body}=device.requests.at(-1);
  assert.deepEqual(Array.from(body.days),page.rule.days);
  assert.deepEqual(Array.from(body.quiet),page.rule.quiet);
  assert.deepEqual(device.load().rule,page.rule);
});
