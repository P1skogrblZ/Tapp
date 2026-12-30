// Run with node scripts/check-atlas-focus.mjs. Browser verification still needs real touch events.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const section = (start,end) => {
  const pos = html.indexOf(start), stop = html.indexOf(end,pos+start.length);
  assert.ok(pos >= 0 && stop > pos,start);
  return html.slice(pos,stop);
};
// Without a focusable ancestor, mobile WebKit can deliver pointerup but omit click on SVG.
assert.match(section('  function mmFigure(', '  function mmWarn('), /<svg [^>]*tabindex="-1"/);
assert.match(html,/\.atlas-model \.atlas-focus\s*\{[^}]*pointer-events:none[^}]*fill:none/);

const lines = new Set(), label = {}, handlers = {};
const doc = {
  addEventListener(type,fn) { handlers[type] = fn; },
  createElementNS() {
    return {setAttribute(k,v) {this[k]=v;}, remove() {lines.delete(this);}};
  }
};
const context = {document:doc,window:doc,clearTimeout,mmShortName:id=>id};
runInNewContext(section('  var atlasCue =', '  var dateDrag ='), context);
const stage = {
  classList:{remove(){}},querySelector:()=>label,
  querySelectorAll(selector) {
    if (selector === '.atlas-focus') return [...lines];
    if (selector === '.pressed') return paths.filter(path=>path.pressed);
    return paths.filter(path=>selector === '.zone[data-m="'+path.dataset.m+'"]');
  }
};
function zone(m,view,mirror) {
  const part = {
    dataset:{m}, closest:s=>s==='.atlas-stage'?stage:part,
    parentNode:{getAttribute:()=>mirror?'scale(-1 1)':null},
    getAttribute:()=>m+'-'+view,
    ownerSVGElement:{appendChild(line){lines.add(line);}},
    classList:{add(){part.pressed=true;},remove(){part.pressed=false;}}
  };
  return part;
}
const paths = ['front','back'].flatMap(view=>[false,true].map(mirror=>zone('traps',view,mirror)));
paths.push(zone('biceps','front',false));
for (const end of ['pointerup','pointercancel','blur']) {
  handlers.pointerdown({target:paths[1],isPrimary:true,button:0});
  assert.equal(label.textContent,'traps');
  assert.deepEqual([...lines].map(line=>[line.d,line.transform]), [
    ['traps-front',undefined],['traps-front','scale(-1 1)'],
    ['traps-back',undefined],['traps-back','scale(-1 1)']
  ]);
  assert.equal(paths[4].pressed,undefined);
  handlers[end]();
  assert.equal(lines.size,0);
  assert.ok(!paths.some(path=>path.pressed));
}
console.log('Atlas focus passed: WebKit click target, both projections, mirrored outlines and release.');
