import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const start=html.indexOf('  var localDiagnostics = '),end=html.indexOf('  /* ---------- messages',start);
assert.ok(start>0 && end>start);
const key='tapp-local-diagnostics-v1', poison='</textarea><img src=x onerror=alert(1)> SECRET /data/x?a=24';
const store=new Map([['trainlog-v1',poison]]), events=new Map(), copied=[];
const field={focus(){this.focused=true},select(){this.selected=true}};
const button={dataset:{},setAttribute(name,value){this[name]=value}};
const state={},copy={};
const box={isConnected:true,querySelector(q){return {'.chip':button,textarea:field,
 '[role="status"]':state,'[data-act="diagnostics-copy"]':copy}[q]}};
const context={
 document:{getElementById:name=>name==='diagnostics'?box:null},
 window:{addEventListener:(k,fn)=>events.set(k,fn), removeEventListener:k=>events.delete(k)},
 localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},
 navigator:{clipboard:{writeText:async text=>copied.push(text)}},
 ui:{tab:'food'},tappBuild:'165',chipBtn:()=>'',esc:s=>s,TypeError
};
runInNewContext(html.slice(start,end),context);
const diag=context.localDiagnostics;
const rows=()=>JSON.parse(store.get(key)).rows;
assert.ok(!store.has(key)&&!events.has('error')&&!events.has('unhandledrejection'));
assert.match(diag.view(),/Выключено/);
diag.toggle();
assert.equal(button['aria-pressed'],'true');
assert.ok(copy.hidden);
const event={type:'error',lineno:21,error:new TypeError(poison),message:poison,filename:poison};
event.error.name=poison;event.error.stack=poison;
events.get('error')(event);
assert.deepEqual(rows(),[['TypeError',21,165,'Питание']]);
context.ui.tab='__proto__';context.tappBuild=poison;
let reads=0;
events.get('unhandledrejection')({type:'unhandledrejection',get reason(){reads++;throw Error(poison)}});
assert.equal(reads,0);
assert.deepEqual(rows()[0],['UnhandledRejection',0,0,'Другое']);
events.get('error')({type:'error',error:{name:poison,message:poison},lineno:poison});
assert.deepEqual(rows()[0],['Error',0,0,'Другое']);
assert.ok(!field.value.includes('SECRET')&&!store.get(key).includes('SECRET'));
context.ui.tab='profile';context.tappBuild='165';
for(let i=1;i<=13;i++)events.get('error')({...event,lineno:i});
assert.deepEqual(rows().map(r=>r[1]),[13,12,11,10,9,8,7,6,5,4]);
assert.equal(copied.length,0);
await diag.copy();
assert.deepEqual(copied,[field.value]);
assert.equal(field.value.split('\n').length,10);
context.navigator.clipboard={writeText(){throw Error(poison)}};
await diag.copy();
assert.ok(field.focused && field.selected);
assert.ok(!state.textContent.includes('SECRET'));
const safe=rows()[0];
const dirty=[safe,...safe.map((_,i)=>safe.map((v,j)=>i===j?poison:v)),[...safe,poison],{},null];
store.set(key,JSON.stringify({enabled:true,rows:dirty}));
events.get('storage')({key});
assert.ok(!diag.view().includes('SECRET'));
assert.equal(field.value,'Сборка 165 · Профиль · TypeError · строка 13');
field.value=poison;
await diag.copy();
assert.ok(!field.value.includes('SECRET'));
const late=events.get('error');
diag.toggle();
assert.ok(!store.has(key)&&!events.has('error')&&!events.has('unhandledrejection'));
assert.equal(field.value,'');
assert.ok(copy.hidden&&field.hidden);
late(event);await diag.copy();
assert.equal(copied.length,1);
assert.deepEqual([...store],[['trainlog-v1',poison]]);
diag.toggle();assert.deepEqual(rows(),[]);
store.delete(key);events.get('storage')({key});
assert.equal(button['aria-pressed'],'false');
assert.ok(!events.has('error'));
context.localStorage.setItem=()=>{throw Error(poison)};
diag.toggle();assert.equal(button['aria-pressed'],'false');
assert.ok(!events.has('error')&&!state.textContent.includes('SECRET'));
console.log('PASS default off, explicit opt-in, untrusted fields and storage, 10 records, manual fallback, erasure, tab sync, quota failure and journal isolation');
