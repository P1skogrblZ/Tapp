import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
function section(start,end) {
  const pos=html.indexOf('  function '+start+'(');
  const stop=html.indexOf(end,pos+1);
  assert.ok(pos>0 && stop>pos,start);
  return html.slice(pos,stop);
}
const button={nextElementSibling:{hidden:true},setAttribute(key,value){this[key]=value;}};
const group={querySelector:()=>button};
const dropRow={};
const doc={body:{classList:{add(){}}},getElementById:id=>fields[id]};
function field(id,value) {
  return {
    id,value,setAttribute(k,v){this[k]=v;},dataset:{entryPad:id.includes('kg')?'decimal':'integer'},
    getAttribute:()=>id, focus(){doc.activeElement=this;},dispatchEvent(){},
    closest:sel=>sel==='.nextset'?group:sel==='.next-drop'?dropRow:null,
    getBoundingClientRect:()=>({top:64,height:44,bottom:108}),
    select(){this.setSelectionRange(0,this.value.length);},
    setSelectionRange(start,end){this.selectionStart=start;this.selectionEnd=end;}
  };
}
const fields={
  'drop-note-0':{},
  'kg-0':field('kg-0','22'),'rp-0':field('rp-0','11'),
  'drop-kg-0':field('drop-kg-0','15,5'),'drop-rp-0':field('drop-rp-0','12')
};
const done={}, ex={sets:[]}, ctx={
  window:{innerHeight:240},document:doc,requestAnimationFrame:cb=>cb(),
  entryPad:{classList:{toggle(){}},querySelector:()=>done,setAttribute(){},hidden:false},
  entryPadInputId:'',entryPadTitle:{},entryPadDecimal:{},heldKey:null,
  Event,commitPadField(){},touchSignal(){},journalViewport:()=>({top:44,bottom:115}),
  cur:()=>({exercises:[ex]}),advOn:()=>true,noSave:false,weightText:String,
  setOptions:new WeakMap([[ex,{type:'d'}]]),setPanels:new WeakSet(),
  num:x=>Number(x.replace(',','.')),setMsg:t=>{ctx.message=t;},
  fitJournalEntry:node=>{ctx.anchor=node;}
};
runInNewContext([
  section('nextPadInput','  function setupFoodPads('),
  section('showEntryPad','  function hideEntryPad('),
  section('entryPadKey','  // A tap uses'),
  section('setPanelOpen','  // Pending types')
].join('\n'),ctx);

function replace(id,keys,hasNext) {
  const input=fields[id];
  input.focus();
  input.setSelectionRange(1,1);
  ctx.showEntryPad(input,true);
  assert.equal(done.textContent,hasNext?'Дальше':'Готово');
  if (hasNext) assert.equal(ctx.nextPadInput(input),fields[id.replace('kg','rp')]);
  for (const key of keys) ctx.entryPadKey(key);
  assert.equal(input.value,keys);
}
replace('kg-0','23',true);
replace('rp-0','8',false);
replace('drop-kg-0','18,5',true);
replace('drop-rp-0','7',false);
fields['drop-kg-0'].focus();
fields['drop-kg-0'].setSelectionRange(1,2);
ctx.showEntryPad(fields['drop-kg-0'],false);
ctx.entryPadKey('6');
assert.equal(fields['drop-kg-0'].value,'16,5');

fields['kg-0'].value='0';
ctx.addSet(0);
assert.equal(ctx.anchor,fields['kg-0']);
assert.match(ctx.message,/начальный вес/);
fields['kg-0'].value='16,5';
ctx.addSet(0);
assert.equal(ctx.anchor,dropRow);
assert.equal(button.nextElementSibling.hidden,false);
assert.equal(button['aria-expanded'],'true');
assert.match(fields['drop-note-0'].textContent,/меньше/);
assert.equal(fields['drop-kg-0']['aria-invalid'],'true');
fields['drop-kg-0'].value='15';
fields['drop-rp-0'].value='201';
ctx.addSet(0);
assert.match(fields['drop-note-0'].textContent,/повторов/);
assert.equal(fields['drop-rp-0']['aria-invalid'],'true');
assert.equal(ex.sets.length,0);
console.log('PASS keypad replacement, manual selection, next field, invalid drop sets and recovery.');
