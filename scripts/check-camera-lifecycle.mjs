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

// A permission response or video.play can settle before the visibility event.

async function openTrack(mode, options={}) {
  win.foodCameraOpen(mode);
  const track={
    readyState:'live',torch:false,
    getCapabilities(){return {torch:true};},
    getSettings(){return {torch:this.torch};},
    async applyConstraints({advanced}){this.torch=advanced.at(-1).torch;},
    stop(){this.readyState='ended';this.torch=false;},
    ...options
  };
  requests.at(-1).resolve({getTracks:()=>[track],getVideoTracks:()=>[track]});
  await flush();
  return track;
}
function gate(){
  let resolve,reject;
  const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});
  return {resolve,reject,promise};
}
for(const mode of ['barcode','label']){
  let playing=0;
  const waiting=openTrack(mode);
  dialog.querySelector('video').play=async()=>{playing++;};
  win.document.hidden=true;
  const track=await waiting;
  assert.equal(playing,0,'hidden document started video playback');
  assert.equal(track.readyState,'ended');
  assert.equal(win.scan.stream,null);
  assert.equal(win.scan.timer,0);
  assert.ok(dialog.classList.contains('offline'));
  visible(true);
  const playingGate=gate();
  const next=openTrack(mode);
  dialog.querySelector('video').play=()=>playingGate.promise;
  const active=await next;
  win.document.hidden=true;
  playingGate.resolve();
  await flush();
  assert.equal(active.readyState,'ended');
  assert.equal(el('light').hidden,true);
  visible(true);
  win.stopScan();
}

// A confirmed barcode stops the stream immediately. A delayed torch response
// must not reactivate its controls during the 320 ms feedback interval.
win.scanFrame=()=>true;
win.showBarcodeTrace=()=>{};
win.checkOK=()=>true;
for(const pending of [false,true]){
  const detection=gate(), lightResponse=gate();
  win.BarcodeDetector=class {detect(){return detection.promise;}};
  const scanReady=openTrack('barcode',pending?{applyConstraints:()=>lightResponse.promise}:{});
  Object.assign(dialog.querySelector('video'),{readyState:2,videoWidth:100,pause(){}});
  dialog.querySelectorAll=()=>[el('light'),el('code')];
  const track=await scanReady;
  const button=el('light'), activation=button.onclick();
  if(pending) await flush(); else await activation;
  detection.resolve([{rawValue:'96385074',format:'ean_8'}]);
  await flush();
  assert.equal(track.readyState,'ended');
  assert.equal(button.disabled,true);
  lightResponse.resolve();
  await activation;
  const result={pressed:button.getAttribute('aria-pressed'),disabled:button.disabled};
  win.stopScan();
  assert.deepEqual(result,{pressed:'false',disabled:true},'stopped barcode light was reactivated');
}
delete win.BarcodeDetector;

// Late failures must not revive the paused scanner or modify the next mode.
for(const mode of ['barcode','label']){
  for(const action of ['hide','switch','ended']){
    const late=gate();
    let calls=0;
    const track=await openTrack(mode,{applyConstraints(){calls++;return late.promise;}});
    const old=el('light'), work=old.onclick();
    await old.onclick();
    assert.equal(calls,1);
    if(action==='hide') visible(false);
    if(action==='ended'){track.readyState='ended';track.onended();}
    if(action==='switch') await openTrack(mode==='barcode'?'label':'barcode');
    const before=dialog.querySelector('.cap').textContent;
    late.reject(Error('stale constraint'));
    await work;
    assert.equal(dialog.querySelector('.cap').textContent,before);
    assert.equal(old.disabled,true);
    assert.equal(track.readyState,'ended');
    if(action==='switch'){
      await el('light').onclick();
      assert.equal(el('light').getAttribute('aria-pressed'),'true');
    } else assert.equal(el('light').hidden,true);
    visible(true);
    win.stopScan();
  }
}
console.log('PASS hidden grants, delayed playback, torch during detection, mode switches, ended tracks and late failures');
