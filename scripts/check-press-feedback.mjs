import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const html = readFileSync(new URL('../index.html',import.meta.url),'utf8');
const section = (start,end)=>{
  const pos=html.indexOf(start), last=html.indexOf(end,pos);
  assert.ok(pos>0 && last>pos);
  return html.slice(pos,last);
};
const listeners={}, frames=[], gestures=[], pulses=[];
const tab={
  isConnected:true, dataset:{act:'tab'}, attributes:[{name:'data-act',value:'tab'},{name:'data-t',value:'profile'}],
  closest:()=>null, classList:{contains:()=>false}, matches:()=>false,
  animate(keyframes,{duration}) {
    gestures.push({keyframes,duration});
    return {cancel(){gestures.push('cancel');}};
  }
};
let targets=[tab], reduce=false, optIn=true;
const context={
  window:{matchMedia:()=>({get matches(){return reduce;}})},
  CSS:{escape:s=>s},consumedKey:null,
  document:{
    hidden:false,addEventListener:(name,cb)=>listeners[name]=cb,querySelectorAll:s=>{
      assert.equal(s,'button[data-act="tab"][data-t="profile"]');
      return targets;
    },
    getElementById:()=>null
  },
  requestAnimationFrame:cb=>frames.push(cb),
  getComputedStyle:()=>({getPropertyValue:k=>({'--press-scale':'.924','--rebound':'1.031','--release-ms':'196'})[k]}),
  navigator:{vibrate:n=>pulses.push(n)},fxOn:k=>k==='h' && optIn
};
runInNewContext(section('  var pressAnimations =','  // Animate changes of state once.'),context);
const press=(control=tab)=>{
  const event={target:{closest:()=>control}};
  listeners.pointerdown(event);
  listeners.click(event);
  frames.shift()?.();
};
press();
assert.deepEqual(Array.from(gestures[0].keyframes,k=>Number(k.scale)),[.924,1.031,1]);
assert.equal(gestures[0].duration,196);
press();
assert.equal(gestures[1],'cancel');
const detached={...tab,isConnected:false};
press(detached);
assert.equal(gestures.length,5,'Release should follow the redrawn control');
targets=[tab,tab];
press(detached);
press({...tab,classList:{contains:name=>name==='key-held'}});
reduce=true;
press({...tab});
assert.equal(gestures.length,5,'No animation for ambiguous redraws, auto-repeat or reduced motion');

runInNewContext(section('  function touchSignal(', '  function tonFields('),context);
context.rest={paused:true,remaining:1000,done:false};
context.restAdd=n=>{context.rest.remaining=Math.max(1000,context.rest.remaining+n*1000);};
context.restToggle=()=>{context.rest.paused=!context.rest.paused;};
context.appear=()=>{};
runInNewContext(section('  function adjustRest(', '  function restAdd('),context);
context.adjustRest(-15);
assert.deepEqual(pulses,[],'At the minimum, no change means no vibration');
context.adjustRest(15);
context.adjustRest(0);
assert.deepEqual(pulses,[7,7]);
optIn=false;
context.adjustRest(0);
assert.deepEqual(pulses,[7,7]);
console.log('PASS spring release, redraw and repeat guards, timer change and vibration setting.');
