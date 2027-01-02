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
  const device={sub:subscription(key),requests,offline:false,result:'missing',zone:'Asia/Tokyo',store};
  const worker=new EventTarget();
  worker.getRegistration=async()=>({active:true,pushManager:{
    getSubscription:async()=>device.sub,
    subscribe:async()=>device.sub=subscription(key)
  }});
  device.load=()=>{
    const Notification={permission:'granted',requestPermission:async()=>'granted'};
    const env={
      window:{TappServices:{publicKey:key.toString('base64url')},TappCalendar:calendar,Notification,PushManager:{}},
      Intl:device.noIntl?undefined:{DateTimeFormat:()=>({resolvedOptions:()=>({timeZone:device.zone})})},
      Notification,navigator:{serviceWorker:worker,onLine:!device.offline},document:new EventTarget(),
      localStorage:{getItem:k=>store.get(k)??null,setItem(k,v){
        if(device.blockWrite)throw Error('quota');
        store.set(k,String(v));
      },removeItem:k=>store.delete(k)},
      WDM:['Пн','Вт','Ср','Чт','Пт','Сб','Вс'],esc:String,crypto,atob,btoa,ArrayBuffer,Uint8Array,
      state:{plan:{week:['train','train','rest','rest','rest','rest','rest']}},
      async spiritRequest(route,body){
        requests.push({route,body});
        if(device.offline)throw Error('offline');
        if(body.action==='skip')return {skip:device.pauseDay};
        return body.action==='test'?{test:device.result}:{};
      }
    };
    if(device.static)delete env.window.TappServices;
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
      settings:()=>env.reminderSettings(),
      resume(){
        env.document.getElementById=id=>id==='push-setup'?form:null;
        env.document.dispatchEvent(new Event('visibilitychange'));
        return {summary:field('summary').textContent,note:field('#notify-zone').textContent};
      },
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
    assert.deepEqual(device.load().rule,{...saved,zone:device.zone});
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
  assert.deepEqual(device.load().rule,{...page.rule,zone:device.zone});
});

test('saved zone survives travel, failed writes and reloads until explicitly updated',async()=>{
  const device=phone();
  const page=device.load();
  assert.match(page.settings(),/пояс старого расписания неизвестен/);
  await page.click('on');
  assert.equal(device.requests[0].body.zone,'Asia/Tokyo');
  assert.equal(JSON.parse(device.store.get('trainlog-remind')).zone,'Asia/Tokyo');
  device.zone='Europe/Moscow';
  assert.match(page.resume().summary,/проверь часовой пояс/);
  assert.match(page.resume().note,/Asia\/Tokyo.*Europe\/Moscow/);
  const reopened=device.load();
  assert.doesNotMatch(reopened.summary(),/09:00/);
  assert.match(reopened.settings(),/Asia\/Tokyo.*Europe\/Moscow/);
  assert.equal(device.requests.length,1);
  device.offline=true;
  assert.match(await reopened.click('on'),/Не удалось/);
  assert.deepEqual(device.load().rule,{...saved,zone:'Asia/Tokyo'});
  device.offline=false;
  await reopened.click('on');
  assert.deepEqual(device.load().rule,{...saved,zone:'Europe/Moscow'});
  assert.equal(device.requests.at(-1).body.zone,'Europe/Moscow');
  assert.match(reopened.resume().summary,/09:00.*18:30/);
  assert.doesNotMatch(reopened.resume().note,/Asia\/Tokyo/);
  await reopened.click('off');
  assert.equal(device.load().rule,null);
});

test('pause shows the acknowledged calendar date in the saved zone across midnight',async()=>{
  const device=phone();
  await device.load().click('on');
  device.zone='Pacific/Honolulu';
  const page=device.load();
  for(const [stamp,expected] of [['2026-12-31','31.12.2026'],['2027-01-01','01.01.2027']]){
    device.pauseDay=stamp;
    assert.ok((await page.click('skip')).includes(expected));
    assert.deepEqual(Object.keys(device.requests.at(-1).body).sort(),['action','sub']);
    assert.equal(device.load().rule.zone,'Asia/Tokyo');
  }
  for(const invalid of [undefined,'2027-02-29','2027-13-01']){
    device.pauseDay=invalid;
    assert.match(await page.click('skip'),/Не удалось/);
  }
});

test('static mode, a legacy time and missing Intl never guess the device zone',async()=>{
  const device=phone();
  device.static=true;
  assert.equal(device.load().settings(),'');
  device.static=false;
  device.store.set('trainlog-remind','09:00');
  const legacy=device.load();
  assert.equal(legacy.rule.at,'09:00');
  device.noIntl=true;
  const page=device.load();
  assert.match(page.settings(),/Не удалось определить/);
  assert.match(await page.click('on'),/часовой пояс/);
  assert.equal(device.requests.length,0);
  assert.equal(device.store.get('trainlog-remind'),'09:00');
  assert.match(await page.click('off'),/отключены/);
});

test('an acknowledged change stays visible for this session if storage fails',async()=>{
  const device=phone();
  await device.load().click('on');
  device.zone='Europe/Moscow';
  device.blockWrite=true;
  const page=device.load();
  assert.match(await page.click('on'),/Копию настроек/);
  assert.doesNotMatch(page.settings(),/Asia\/Tokyo/);
  assert.match(page.resume().summary,/09:00.*18:30/);
  assert.equal(device.load().rule.zone,'Asia/Tokyo');
  device.blockWrite=false;
  await page.click('on');
  assert.equal(device.load().rule.zone,'Europe/Moscow');
});
