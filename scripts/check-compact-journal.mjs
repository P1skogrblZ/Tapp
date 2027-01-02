import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8').replaceAll('\r','');
function section(start,stop) {
  const pos=html.indexOf(start), end=html.indexOf(stop,pos+1);
  assert.ok(pos>0 && end>pos,start);
  return html.slice(pos,end);
}

function fixture() {
  const work={kg:75,reps:9,rir:0,rs:169};
  const warm={kg:30,reps:10,pain:1};
  const ex={name:'Жим',sets:[work],warm:[warm]};
  const fields={'se-kg':{value:'32,5',focus(){},select(){}},'se-rp':{value:'8'}};
  const e={s:{exercises:[ex]},ui:{date:'2027-01-01'},work,warm,ex,fields,
    document:{getElementById:id=>fields[id]},weightText:String,pad:n=>String(n).padStart(2,'0'),
    ic:n=>'<svg>'+n+'</svg>',num:v=>Number(v.replace(',','.')),
    beginSetChange:()=>{},commitSetChange:()=>true,touchSignal(){},render(){},renderSetChange(){},
    hideEntryPad(){},revealWorkoutEntry(x,set){e.revealed=set;},setMsg(msg){e.error=msg;}};
  runInNewContext([
    section('  function setTags(', '  function techniqueSwitch('),
    section('  function setRow(', '  var EX_RANGES'),
    section('  function nextPadInput(', '  function setupFoodPads('),
    "function act(a,warm){const i=0,b={dataset:{j:'0',w:warm?'1':'0'}};if(false){}",
    section("    else if (a === 'setedit')","    else if (a === 'delset')"),'}'
  ].join('\n'),e);
  return e;
}

test('Row controls and content belong to one set even if both lists have index 0',()=>{
  const e=fixture();
  e.ui.postSet={date:e.ui.date,name:e.ex.name,w:true,j:0};
  const a=e.warmRows(e.ex,0),b=e.setRow(e.ex,0,e.work,0);
  assert.match(a,/setedit" data-w="1"/);
  assert.match(a,/aria-controls="recorded-options-0"/);
  assert.match(a,/class="postset".*postclose.*<\/section><\/li>/);
  assert.doesNotMatch(b,/class="postset"/);
  assert.match(b,/запас 0/);
  assert.match(b,/отдых 2:49/);
  assert.equal(e.nextPadInput({id:'se-kg'}),e.fields['se-rp']);
});

test('Correct, cancel and validate a warm-up without touching the working set',()=>{
  const e=fixture(), before={...e.work};
  e.act('setedit',true);
  assert.equal(e.ui.setEdit,e.warm);
  assert.match(e.warmRows(e.ex,0),/setsave" data-w="1"/);
  e.act('setcancel',true);
  assert.equal(e.ui.setEdit,null);
  assert.equal(e.warm.kg,30);
  e.act('setedit',true);
  e.fields['se-rp'].value='0';
  e.act('setsave',true);
  assert.match(e.error,/повторов/);
  assert.equal(e.ui.setEdit,e.warm);
  e.fields['se-rp'].value='8';
  e.act('setsave',true);
  assert.deepEqual(e.warm,{kg:32.5,reps:8,pain:1});
  assert.equal(e.revealed,e.warm);
  assert.deepEqual(e.work,before);
  e.act('setedit',false);
  e.act('setsave',true);
  assert.equal(e.ui.setEdit,e.work);
  e.act('setsave',false);
  assert.deepEqual(e.work,{...before,kg:32.5,reps:8});
});

test('Storage refusal keeps the current journal, preview and draft intact for retry',()=>{
  const original={name:'before'}, next={name:'after'}, calls=[];
  const e={state:original,stateHasData:()=>true,ui:{drafts:{a:42},undo:{},importPending:next},
    journalInside:true,journalRaw:null,journalRevision:0,journalEpoch:0,journalConflict:null,recoverySource:null,
    localStorage:{getItem:()=>null,setItem(){throw Error('quota');},removeItem:k=>calls.push(k)},
    snapPut:(kind,json)=>calls.push([kind,JSON.parse(json)]),scheduleSnap:()=>calls.push('snap'),
    LS_KEY:'journal',SESS_KEY:'draft',saveInfo:{},setMsg:s=>calls.push(s)};
  runInNewContext(section('  function writeJournal(', '  var recoveryReady=')+section('  function commitJournalCopy(', '  function loadLocal('),e);
  assert.equal(e.commitJournalCopy(next,'pre-import'),false);
  assert.equal(e.state,original);
  assert.equal(e.ui.importPending,next);
  assert.equal(e.ui.drafts.a,42);
  assert.equal(calls.length,1);
  assert.match(calls[0],/Журнал не изменён/);
  e.localStorage.setItem=(k,v)=>calls.push([k,JSON.parse(v)]);
  assert.equal(e.commitJournalCopy(next,'pre-import'),true);
  assert.deepEqual(calls.slice(1),[['journal',{_rev:1,...next}],['pre-import',original],'draft','snap']);
  assert.equal(e.state,next);
  assert.equal(e.ui.importPending,null);
  assert.equal(e.ui.undo,null);
});
