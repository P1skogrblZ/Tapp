import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
function section(start, end) {
  const pos = html.indexOf(start), until = html.indexOf(end, pos + start.length);
  assert.ok(pos >= 0 && until > pos, start);
  return html.slice(pos, until);
}

// An incomplete curve truncates the SVG path and silently removes part of
// the touch target. Check the absolute commands used by our muscle outlines.
function checkOutline(path, id) {
  assert.match(path, /^M[MLHVQCZ\d .,-]+Z$/,id);
  const arity = {M:2,L:2,H:1,V:1,Q:4,C:6};
  for (const [,command,coords] of path.matchAll(/([MLHVQCZ])([^MLHVQCZ]*)/g)) {
    if(command==='Z') { assert.equal(coords.trim(),'',id); continue; }
    const numbers=coords.trim().split(/[\s,]+/);
    assert.ok(coords.trim() && numbers.every(n=>Number.isFinite(Number(n))), id);
    assert.equal(numbers.length%arity[command],0,id+' has an incomplete '+command+' command');
  }
}
assert.throws(()=>checkOutline('M124 463 Q118 498 151 501 183 502Z','test'),/incomplete Q/);

const ctx = {
  state:{sessions:{}}, ui:{mmDays:7, range:'1m'},
  todayStr:()=>100, addDays:(t,d)=>t+d,
  musclesFor:()=>({p:['chest_mid'],s:['triceps']})
};
runInNewContext([
  section('  var AVATARS = [','  var IMG ='),
  section('  var MM = [','  var MM_RULES'),
  section('  function periodLog()', '  function rhythmCard('),
  section('  function mmPeriod()', '  function mmWarn('),
  section('  function groupExercises(', '  function mmFocusFigure('),
  section('  var RANGES = ', '  function hasData(')
].join('\n'), ctx);

assert.equal(ctx.MM_IDS.length, 21);
// Every selectable region must appear on both sides, in its assigned colour.
assert.deepEqual(Object.keys(ctx.atlasLooks).sort(),Array.from(ctx.AVATARS,a=>a.id).sort());
const figures = new Set(), suits = new Set(), outlines = new Map();
for (const avatar of ctx.AVATARS) {
  ctx.state.prof = {avatar:avatar.id};
  assert.ok(existsSync(new URL('../'+avatar.file,import.meta.url)));
  const covered = new Set();
  const levels = Object.fromEntries(ctx.MM_IDS.map((id,i)=>[id,i%4]));
  for (const view of ['front','back']) {
    const svg = ctx.mmFigure(view,levels);
    assert.ok(svg.includes('data-avatar="'+avatar.id+'"'));
    // Only distinct full-body views belong in this frame, never a clipped portrait.
    assert.doesNotMatch(svg, /assets\/avatars|<clipPath/);
    const art = svg.match(/<image class="atlas-art" pointer-events="none" href="(assets\/atlas-knights\/([^"]+)\.png)" x="-(\d+)" y="0" width="1774" height="887"/);
    assert.ok(art,avatar.id);
    const [,file,sheet,x]=art;
    assert.ok(sheet.split('_').includes(avatar.id));
    const pixels = readFileSync(new URL('../'+file,import.meta.url));
    assert.deepEqual([pixels.readUInt32BE(16),pixels.readUInt32BE(20)],[1774,887]);
    const column = (avatar.id.startsWith('q-') ? 2 : 0) + Number(view==='back');
    assert.ok(Math.abs(+x - [263,666,1119,1527][column]) < 22);
    assert.ok(!suits.has(file+x));
    suits.add(file+x);
    assert.ok(!svg.includes('undefined'));
    assert.ok(!figures.has(svg));
    figures.add(svg);
    const halves = svg.split('<g class="atlas-mirror" transform="scale(-1 1)">');
    assert.equal(halves.length,2);
    const regions = halves.map(half=>Array.from(half.matchAll(/class="zone load-(\d)" data-act="mmsel" data-m="(\w+)" d="([^"]+)"/g), m=>m.slice(1)));
    assert.deepEqual(regions[0],regions[1]);
    const key=avatar.id[0]+'-'+view;
    const paths=Object.fromEntries(regions[0].map(([,id,d])=>[id,d]));
    if(outlines.has(key)) assert.deepEqual(paths,outlines.get(key));
    outlines.set(key,paths);
    assert.deepEqual(Object.keys(paths).sort(), (view==='front'
      ? ['abs_up','abs_low','biceps','chest_up','chest_mid','chest_low','delt_front','quads']
      : ['delt_rear','midback','lowback','glutes','hamstrings'])
      .concat(['delt_side','adductors','forearms','calves','lats','obliques','traps','triceps']).sort());
    if (view === 'back') {
      const ids = regions[0].map(([,id])=>id);
      assert.ok(ids.includes('delt_rear') && ids.includes('midback'));
      assert.ok(!ids.includes('delt_front') && !ids.includes('biceps'));
    }
    for(const [level,id,path] of regions[0]){
      assert.equal(+level,levels[id]);
      checkOutline(path,avatar.id+' '+view+' '+id);
      covered.add(id);
    }
  }
  assert.deepEqual([...covered].sort(),Array.from(ctx.MM_IDS).sort());
}
for (const view of ['front','back']) {
  const male=outlines.get('k-'+view), female=outlines.get('q-'+view);
  for(const id of Object.keys(male)) assert.notEqual(male[id],female[id],view+' '+id);
}
for (const id of ctx.MM_IDS) {
  assert.ok(existsSync(new URL('../assets/'+ctx.MM_DETAIL_ART[id],import.meta.url)),id);
  const [x,y,aspect] = ctx.MM_PLATES[id];
  assert.ok(x>0 && x<100 && y>0 && y<100 && aspect>0,id);
}
assert.deepEqual([0,.5,3.99,4,9.99,10,20].map(ctx.mmLevel),[0,1,1,2,2,3,3]);
assert.equal(ctx.rangePts([{date:70},{date:71},{date:100}]).length,2);
for (const days of [7,30,90]) {
  ctx.ui.mmDays=days;
  ctx.state.sessions={};
  // Include the first day in each window and exclude the day before both windows.
  for (const date of [101-days,101-days*2,100-days*2]) {
    ctx.state.sessions[date]={date,exercises:[{name:'Жим',sets:[{},{}]}]};
  }
  const load=ctx.mmLoad();
  assert.equal(load.raw.chest_mid,2);
  assert.equal(load.raw.triceps,1);
  assert.equal(load.freq.triceps,1);
  assert.equal(load.since.triceps,days-1);
  assert.equal(load.prev.triceps,1);
  assert.equal(load.prev.chest_mid,2);
  assert.equal(load.week.triceps,7/days);
  assert.equal(ctx.groupExercises(['triceps'])[0].load,1);
  assert.equal(ctx.groupExercises(['chest_mid','triceps'])[0].load,2);
  ctx.state.sessions[100]={date:100,exercises:Array.from({length:8},(_,i)=>({name:'Движение '+i,sets:[{}]}))};
  const rows=ctx.groupExercises(['triceps']);
  assert.equal(ctx.mmLoad().freq.triceps,2);
  assert.equal(ctx.mmLoad().since.triceps,0);
  ctx.state.sessions[100].exercises[0].sets[0].rir=4;
  ctx.state.sessions[100].exercises[1].sets[0].rir=3;
  const effort=ctx.mmLoad();
  assert.equal(effort.rn.chest_mid,2);
  assert.equal(effort.nf.chest_mid,1);
  assert.equal(effort.lw.chest_mid,1);
  assert.equal(rows.length,9);
  assert.equal(rows.reduce((sum,row)=>sum+row.load,0),ctx.mmLoad().raw.triceps);
}
console.log('Atlas: all avatar variants, 21 plates, period boundaries, thresholds and exercise breakdown passed.');
ctx.setCount = session => session ? session.exercises.reduce((n, ex) => n + ex.sets.length,0) : 0;
for (const days of [7,30,90]) {
  ctx.ui.mmDays = days;
  ctx.state.sessions = {};
  for (const [offset,n] of [[1,10],[0,2],[1-days,1],[-days,3],[1-2*days,4],[-2*days,20]]) {
    ctx.state.sessions[100+offset] = {exercises:[{sets:Array(n),warm:[{}]}]};
  }
  const log = ctx.periodLog();
  assert.equal(log.sets,3);
  assert.equal(log.before,7);
  assert.deepEqual(Array.from(log.rows, r => r.date),[100,101-days]);
}
console.log('Period log passed: current and preceding windows, future dates and warmups.');
