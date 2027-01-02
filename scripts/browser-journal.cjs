'use strict';
// Run from the repository root with playwright-core available, e.g.
// node scripts/browser-journal.cjs chromium  (or webkit). No live service or real user profile.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const pw=require('playwright-core'),engine=process.argv[2]||'chromium';
const origin='http://127.0.0.1:17861', root=process.cwd();
const src=fs.readFileSync('index.html','utf8').replace('  var LBL_KEYS','  window.runTest = s => eval(s);\n  var LBL_KEYS');
const run=(p,code)=>p.evaluate(s=>window.runTest(s),code);
const wait=(p,code)=>p.waitForFunction(s=>window.runTest(s),code,{timeout:5500});
const ready=async p=>{await wait(p,'ui.loaded && recoveryReady && !journalBusy');};
const errors=[];
if(!src.includes('window.runTest ='))throw Error('Missing test entry point');
async function start(browser,noLocks=false){
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block',reducedMotion:'reduce'});
 ctx.on('page',p=>{p.on('pageerror',e=>{errors.push(e.message);console.log(String(e.stack).slice(0,320))});p.setDefaultTimeout(5200)});
 await ctx.addInitScript(()=>Object.defineProperty(navigator,'onLine',{value:false}));
 if(noLocks)await ctx.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:null}));
 await ctx.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.origin!==origin)return r.abort();
  if(u.pathname==='/index.html')return r.fulfill({body:src,contentType:'text/html;charset=utf-8'});
  const f=path.resolve(root,'.'+decodeURIComponent(u.pathname));
  if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});
  return r.fulfill({path:f});});
 return ctx;
}
async function tab(ctx,stale){
 const p=await ctx.newPage();if(stale)await p.addInitScript(()=>window.addEventListener('storage',e=>e.stopImmediatePropagation(),true));
 await p.goto(origin+'/index.html');await ready(p);return p;
}
async function set(p,v){
 await run(p,`document.querySelector('#kg-0').value='${v}';document.querySelector('#rp-0').value='8';document.querySelector('[data-act=addset]').click()`);
 await wait(p,'!journalBusy');
}
const init=`localStorage.setItem(ONBOARD_KEY,'done');ui.onboard=false;state.plan.days[ui.date]='train';state.sessions[ui.date]={date:ui.date,exercises:[{name:'Жим гантелей',warm:[],sets:[]}]};journalTurn(function(){saveLocal();render()})`;
const values='JSON.parse(localStorage.getItem(LS_KEY)).sessions[ui.date].exercises[0].sets.map(s=>s.kg)';
async function tabs(browser,noLocks){
 const c=await start(browser,noLocks), a=await tab(c);await run(a,init);
 const b=await tab(c,true), viewer=await tab(c);
 await run(viewer,"ui.drafts['Жим гантелей']={kg:'29',reps:'7',u:1};render()");
 await run(b,"ui.drafts['Жим гантелей']={kg:'26',reps:'8',u:1};render()");
 await set(a,20);await set(a,22);await set(b,26);
 await viewer.bringToFront();
 await wait(viewer,'cur().exercises[0].sets.length===3');
 assert.deepEqual(await run(viewer,'cur().exercises[0].sets.map(s=>s.kg)'),[20,22,26]);
 assert.equal(await run(viewer,"document.getElementById('kg-0').value"),'29');
 await Promise.all([set(a,28),set(b,30)]);
 assert.deepEqual((await run(a,values)).sort(),[20,22,26,28,30]);
 await a.reload();await ready(a);
 assert.equal(await run(a,'cur().exercises[0].sets.length'),5);
 const staleImport=await tab(c,true);
 await run(a,"journalTurn(function(){cur().note='from A';saveLocal()})");
 assert.equal(await run(staleImport,"journalTurn(function(){return commitJournalCopy(JSON.parse(journalInitial),'pre-import')})"),false);
 assert.equal(await run(staleImport,"JSON.parse(localStorage.getItem(LS_KEY)).sessions[ui.date].note"),'from A');
 await staleImport.close();
 const stale=await tab(c,true);
 await run(a,"journalTurn(function(){cur().exercises[0].sets.splice(0,1);saveLocal()})");
 await run(stale,"journalTurn(function(){cur().exercises[0].sets[0].kg=98;saveLocal();render();})");
 await wait(stale,'journalConflict && journalConflict.saved');
 assert.equal((await run(stale,values)).length,4);
 await run(stale,"document.querySelector('[data-act=journal-compare]').click()");
 await wait(stale,'ui.importPending && !journalBusy');
 assert.equal(await run(stale,'ui.importPending.sessions[ui.date].exercises[0].sets[0].kg'),98);
 console.log('PASS',engine,noLocks?'IDB':'WebLocks','two + one, simultaneous, refresh, reload, delete/edit conflict');
 await c.close();
}
const readSnaps=`new Promise(resolve=>idbRun('readonly',os=>os.getAll(),r=>resolve(r.map(x=>[x.id,Object.keys(JSON.parse(x.json).sessions).length,!!x.hold]))))`;
async function directEdits(browser){
 const c=await start(browser),p=await tab(c);
 await run(p,init);
 await run(p,`journalTurn(function(){
   cur().exercises[0].sets.push({kg:35,reps:9,d:1,dk:20,dr:6});saveLocal();render();
 })`);
 await run(p,"document.querySelector('[data-act=postopen]').click()");
 await run(p,`let el=document.getElementById('post-dk');el.value='21,5';
   el.dispatchEvent(new Event('change',{bubbles:true}))`);
 await wait(p,'!journalBusy');
 assert.equal(await run(p,'JSON.parse(journalRaw).sessions[ui.date].exercises[0].sets[0].dk'),21.5);
 await run(p,`openBodyLog();selectBodyDay(ui.date,'measurements');render();
   let arm=document.getElementById('measure-arm');arm.value='33,5';
   arm.dispatchEvent(new Event('input',{bubbles:true}));
   arm.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))`);
 await wait(p,'!journalBusy');
 assert.equal(await run(p,'JSON.parse(journalRaw).measurements[0].arm'),33.5);
 console.log('PASS',engine,'drop-set changes and measurements saved using Enter');
 await c.close();
}
async function restart(browser){
 const c=await start(browser);let p=await tab(c);
 await run(p,init);await set(p,45);
 await run(p,`journalTurn(function(){
   cur().exercises[0].note='Уже в журнале';
   state.cal[ui.date]=[{n:'Творог',k:247,p:22,f:11,c:15}];saveLocal();
   if(!rest.total)beginRest(120000,120000);
   document.querySelector('[data-act=resttoggle]').click();
 })`);
 const remaining=await run(p,'rest.remaining');
 assert.ok(remaining>0 && await run(p,'rest.paused'));
 await p.close();p=await tab(c);
 assert.deepEqual(await run(p,'[cur().exercises[0].note,cur().exercises[0].sets[0].kg,state.cal[ui.date][0].k,rest.paused,rest.remaining]'),
   ['Уже в журнале',45,247,true,remaining]);
 console.log('PASS',engine,'close and reopen, note, meal, set and paused rest duration');
 await c.close();
}
async function nutrition(browser){
 const c=await start(browser),p=await tab(c);
 await run(p,`ui.onboard=false;ui.tab='food';ui.date='2026-03-05';
   state.cal={'2026-03-02':[{k:2000,p:120,f:80,c:200}],'2026-03-03':[400]};
   state.foodClosed={'2026-03-02':true};ui.foodClosedOnly=false;render()`);
 const report=async()=> (await p.locator('.food-week').innerText()).replace(/\s/g,'');
 await p.locator('[data-act=food-report]').first().click();
 let week=await report();
 assert.ok(week.includes('2/7')&&week.includes('1200ккал/день')&&week.includes('безБЖУ'),week);
 await p.locator('[data-act=food-filter]').first().click();
 week=await report();
 assert.ok(week.includes('1/7')&&week.includes('2000ккал/день')&&!week.includes('безБЖУ'),week);
 console.log('PASS',engine,'weekly averages, missing macros and closed-day filter');
 await c.close();
}
async function backup(browser){
 const source=await start(browser),a=await tab(source);
 await run(a,init);await set(a,26);
 await run(a,`journalTurn(function(){
   state.body=[{date:ui.date,kg:81.3}];state.measurements=[{date:ui.date,arm:34.5}];
   state.cal[ui.date]=[{n:'Рис',g:100,k:120,p:3,c:27}];state.foodClosed[ui.date]=true;
   state.goals.kcal=2450;state.prof.h=179;cur().note='Сохранилась заметка';saveLocal();
   Object.defineProperty(navigator,'canShare',{value:()=>false});
   ui.tab='profile';ui.sub='data';render();
 })`);
 const download=a.waitForEvent('download');
 await a.locator('[data-act=export]').first().click();
 const data=fs.readFileSync(await (await download).path());
 await source.close();
 const target=await start(browser),b=await tab(target);
 await run(b,"ui.onboard=false;ui.tab='profile';ui.sub='data';render()");
 const upload=buffer=>b.locator('#import-file').setInputFiles({name:'training.json',mimeType:'application/json',buffer});
 const merge=async()=>{
   await wait(b,'!!ui.importPending');
   await b.locator('[data-act=importmerge]').click();
   await wait(b,'!ui.importPending && !journalBusy');
 };
 await upload(data);await merge();await upload(data);await merge();
 await b.reload();await ready(b);
 assert.deepEqual(await run(b,values),[26]);
 assert.deepEqual(await run(b,'[state.body.length,state.body[0].kg,state.measurements[0].arm,state.cal[ui.date].length,state.cal[ui.date][0].k,state.foodClosed[ui.date],state.goals.kcal,state.prof.h,cur().note]'),
   [1,81.3,34.5,1,120,true,2450,179,'Сохранилась заметка']);
 const before=await run(b,'journalRaw');
 const broken=JSON.parse(data.toString('utf8'));broken.data.sessions={};
 await upload(Buffer.from(JSON.stringify(broken)));
 await wait(b,"document.getElementById('msg').textContent.includes('повреждена')");
 assert.equal(await run(b,'!!ui.importPending'),false);
 await upload(Buffer.from('{bad'));
 await wait(b,"document.getElementById('msg').textContent.includes('прочитать')");
 assert.equal(await run(b,'!!ui.importPending'),false);
 assert.equal(await run(b,'localStorage.getItem(LS_KEY)'),before);
 console.log('PASS',engine,'download, import twice in clean profile, reload, damaged checksum and broken JSON');
 await target.close();
}
async function quota(browser){
 const c=await start(browser),a=await tab(c);
 await run(a,init);await set(a,25);
 await run(a,'snapNow()');await wait(a,"snapCache.some(x=>x.id==='latest')");
 await run(a,`window.originalWrite=Storage.prototype.setItem;
   Storage.prototype.setItem=function(k,v){if(k===LS_KEY)throw new DOMException('Full','QuotaExceededError');return window.originalWrite.call(this,k,v)}`);
 await set(a,29);
 assert.deepEqual(await run(a,values),[25]);
 assert.equal(await run(a,'saveInfo.ok'),false);
 assert.equal(await run(a,'cur().exercises[0].sets.length'),1);
 await run(a,'Storage.prototype.setItem=window.originalWrite');
 await set(a,29);
 assert.deepEqual(await run(a,values),[25,29]);
 await run(a,`window.originalPut=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(v){
   const req=window.originalPut.call(this,v);
   if(v.id==='latest')req.onsuccess=()=>this.transaction.abort();
   return req;
 };snapNow()`);
 await wait(a,'snapInfo.writeOk===false');
 assert.equal(await run(a,"new Promise(resolve=>idbRun('readonly',os=>os.get('latest'),r=>resolve(JSON.parse(r.json).sessions[ui.date].exercises[0].sets.length)))"),1);
 await run(a,'IDBObjectStore.prototype.put=window.originalPut');
 console.log('PASS',engine,'quota, retry and aborted IDB transaction');
 await c.close();
}
async function recovery(browser,injected){
 const c=await start(browser),a=await tab(c);
 await run(a,init);
 await run(a,`journalTurn(function(){state.sessions={};for(let i=1;i<=30;i++){let day=addDays(ui.date,-i);state.sessions[day]={date:day,finished:true,exercises:[{name:'Жим гантелей',warm:[],sets:[{kg:20,reps:9}]}]}}saveLocal();snapNow()})`);
 await wait(a,"snapCache.some(x=>x.id==='latest')");
 await run(a,`localStorage.clear();clearTimeout(snapTimer);snapTimer=0;${injected?"localStorage.setItem(LS_KEY,JSON.stringify({sessions:{[ui.date]:{date:ui.date,exercises:[{name:'Жим гантелей',warm:[],sets:[{kg:44,reps:8}]}]}}}))":""}`);
 await a.reload();await ready(a);await wait(a,'ui.restore');
 if(!injected){await run(a,init);await set(a,44)}
 await run(a,"snapNow();window.dispatchEvent(new Event('pagehide'))");
 await a.reload();await ready(a);await wait(a,'ui.restore');
 const snaps=await run(a,readSnaps);
 assert.ok(snaps.some(x=>x[0]==='latest'&&x[1]===30&&x[2]),JSON.stringify(snaps));
 assert.ok(snaps.some(x=>x[0].startsWith('d-')&&x[1]===30));
 assert.deepEqual(await run(a,values),[44]);
 await run(a,"document.querySelector('[data-act="+(injected?'snapdismiss':'snaprestore')+"]').click()");
 await wait(a,'!journalBusy && (!ui.restore || ui.importPending)');
 if(await run(a,'!!ui.importPending'))await run(a,"document.querySelector('[data-act=importmerge]').click()");
 await wait(a,'!ui.restore && !journalBusy');
 const n=injected?1:31;
 assert.equal(await run(a,'Object.keys(state.sessions).length'),n);
 await run(a,"snapNow()");await a.waitForTimeout(140);await a.reload();await ready(a);
 assert.equal(await run(a,'Object.keys(state.sessions).length'),n);assert.equal(await run(a,'!!ui.restore'),false);
 assert.deepEqual(await run(a,values),[44]);
 await run(a,`new Promise(resolve=>idbRun('readwrite',os=>{for(let i=1;i<=9;i++)os.put({id:'d-'+addDays(ui.date,-i),json:journalRaw,t:Date.now()-i*86400000})},resolve))`);
 await run(a,'snapNow()');await a.waitForTimeout(230);
 const result=await run(a,readSnaps);
 assert.ok(result.some(x=>x[0].startsWith('protected-')&&x[1]===30),JSON.stringify(result));
 assert.equal(result.filter(x=>x[0].startsWith('d-')).length,7);
 console.log('PASS',engine,injected?'injected → decline':'via addSet → restore','held 30, new',n,'+ archive, 9-day rotation');
 await c.close();
}
async function main(){
 const checks={
   tabs:browser=>tabs(browser,false),
   idb:browser=>tabs(browser,true),
   restore:browser=>recovery(browser,false),
   decline:browser=>recovery(browser,true),
   quota,backup,restart,nutrition,directEdits
 };
 const selected=process.argv[3];
 if(selected && !(selected in checks))throw Error('Unknown scenario '+selected);
 const launch=engine==='chromium'?{args:['--disable-gpu']}:
   {executablePath:process.env.PLAYWRIGHT_WEBKIT_EXECUTABLE_PATH};
 const browser=await pw[engine].launch(launch);
 try{
   for(const [name,check] of Object.entries(checks)){
     if(selected && selected!==name)continue;
     try{await check(browser);}
     catch(error){console.error(name,error);process.exitCode=1;}
   }
   assert.deepEqual(errors,[]);
 }finally{
   await browser.close();
 }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
