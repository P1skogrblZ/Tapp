import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';

const html = readFileSync(new URL('../index.html',import.meta.url), 'utf8');
const listeners = {}, requests = [], photos = [], codes = [];
let dialog;
function element() {
  const values = {}, classes = new Set(), children = new Map();
  return {
    dataset:{},isConnected:true, value:'', play:async()=>{},
    setAttribute(k,v) {values[k]=v;}, getAttribute(k) {return values[k];},
    classList:{add:k=>classes.add(k), remove:k=>classes.delete(k), contains:k=>classes.has(k)},
    querySelector(k){
      if (!children.has(k)) children.set(k,element());
      return children.get(k);
    },
    remove(){this.isConnected=false;dialog=null;}
  };
}
const win={
  addEventListener:(name,fn)=>{listeners[name]=fn;},
  document:{
    hidden:false, createElement:element,
    addEventListener:(name,fn)=>{listeners[name]=fn;},
    body:{appendChild:o=>{dialog=o;}},
    getElementById:id=>id==='scan'?dialog:dialog?.querySelector('#'+id)
  },
  navigator:{mediaDevices:{getUserMedia:()=>new Promise((resolve,reject)=>requests.push({resolve,reject}))}},
  clearTimeout, setTimeout, ui:{}, ic:()=>'', handleCode:n=>codes.push(n), lblFile:input=>photos.push(input.files[0])
};
win.window=win;
runInNewContext(html.slice(html.indexOf('  var scan = {'), html.indexOf('  function setNote(t)')),win);
win.loadZXing=async()=>null;
win.barcodePhoto=async file=>file.code;
const el=k=>dialog.querySelector('#scan-'+k);
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function visible(show){
  win.document.hidden=!show;
  listeners.visibilitychange();
}
async function grant(i) {
  const track={
    readyState:'live',torch:false,
    getSettings(){return {torch:this.torch};},
    async applyConstraints({advanced}){this.torch=advanced[0].torch;},
    stop(){this.readyState='ended';this.torch=false;}
  };
  requests[i].resolve({getTracks:()=>[track],getVideoTracks:()=>[track]});
  await flush();
  return track;
}
win.foodCameraOpen('barcode');
el('code').value='9638';
const first=await grant(0);
await el('light').onclick();
assert.equal(first.torch,true);
visible(false);
assert.equal(first.readyState,'ended');
assert.equal(first.torch,false);
assert.equal(win.scan.timer,0);
assert.equal(el('light').hidden,true);
assert.equal(dialog.querySelector('video').srcObject,null);
visible(true);
assert.equal(requests.length,1);
el('resume').onclick();
assert.equal(el('code').value,'9638');
visible(false);
visible(true);
el('resume').onclick();
const current=await grant(2);
assert.equal((await grant(1)).readyState,'ended');
assert.equal(current.readyState,'live');
win.foodCameraOpen('label');
assert.equal(current.readyState,'ended');
const label=await grant(3);
const fileInput=el('photo');
visible(false);
assert.equal(label.readyState,'ended');
fileInput.files=['chosen-label'];
fileInput.onchange();
visible(true);
assert.deepEqual(photos,['chosen-label']);
assert.equal(dialog,null);
win.foodCameraOpen('barcode');
requests[4].reject({name:'NotAllowedError'});
await flush();
assert.match(dialog.querySelector('.cap').textContent,/Разреши/);
el('resume').onclick();
const input=el('photo');
input.files=[{code:'96385074'}];
await input.onchange();
assert.deepEqual(codes,['96385074']);
assert.equal((await grant(5)).readyState,'ended');
win.foodCameraOpen('label');
const final=await grant(6);
listeners.pagehide();
assert.equal(final.readyState,'ended');
assert.equal(win.scan.pause,null);
assert.equal(dialog,null);
console.log('PASS scanner hide, torch, late grants, manual code, gallery, retry and pagehide');
