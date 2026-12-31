import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const start = source.indexOf('  function journalViewport(');
const end = source.indexOf('  function revealAddedExercise(', start);
assert.ok(start > 0 && end > start);

function box(top, height) {
  return {offsetHeight:height, getBoundingClientRect:()=>({top,height,bottom:top+height})};
}

const set = {}, warm = {}, exercise = {sets:[set],warm:[warm]};
const bars = {top:box(-1200,54), rest:box(488,64), msg:box(10,66)};
let row, focus, selector, moves, submit;
const card = {querySelector:s=>s.includes('addset')?submit:null,classList:{add(){}},addEventListener(){}};
const control = {
  closest:tag=>tag==='li'?row:card,
  focus:options=>{focus=options.preventScroll;},
  getBoundingClientRect:()=>row.getBoundingClientRect()
};
const ctx = {
  cur:()=>({exercises:[{},exercise]}), ui:{tab:'today'},
  nav:box(556,75), entryPad:{hidden:true,offsetHeight:280},
  document:{body:{},getElementById:id=>bars[id]},
  getComputedStyle:()=>({paddingTop:'0px'}),
  window:{innerHeight:640,scrollBy:options=>moves.push(options.top)},
  app:{querySelector:s=>{selector=s;return control;}}, appear(){}
};
runInNewContext(source.slice(start,end), ctx);
function check(top, shouldScroll, target=set) {
  row=box(top,46);
  row.closest=control.closest;
  moves=[]; focus=false;
  ctx.revealWorkoutEntry(exercise,target);
  assert.equal(focus,true);
  assert.equal(moves.length,Number(shouldScroll));
  const result = top-(moves[0]||0);
  assert.ok(result >= ctx.journalViewport().top);
  assert.ok(result+46 <= ctx.journalViewport().bottom);
}

// The old check used the scrolled header's negative bottom as the top edge.
check(-560,true);
assert.match(selector,/setb.*data-i="1".*data-j="0"/);
check(40,true);
check(140,false);
// A visible row should move just enough to expose the next submit button above rest.
submit=box(445,52);
check(140,true);
assert.equal(moves[0],23);
submit=box(395,52);
check(140,false);
// If both cannot fit on a small phone, leave the new row in view.
submit=box(568,52);
check(140,false);
submit=null;
check(455,true,warm);
assert.match(selector,/postopen.*data-w="1".*data-i="1".*data-j="0"/);
check(1200,true,null);
assert.match(selector,/ex-title.*data-i="1"/);
bars.rest=box(0,0);
bars.msg=box(480,52);
check(442,true);
bars.msg=box(0,0);
check(442,false);
check(528,true);
ctx.entryPad.hidden=false;
check(320,true);
bars.top=box(0,54);
check(10,true);
ctx.ui.tab='food';
moves=[]; focus=false;
ctx.revealWorkoutEntry(exercise,set);
assert.deepEqual(moves,[]);
assert.equal(focus,false);
console.log('Workout entry stays clear of header, toasts, timer, numeric pad and navigation.');
