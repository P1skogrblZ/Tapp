import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';

const read = file=>readFileSync(new URL('../'+file,import.meta.url));
const html = read('index.html').toString();
const start = html.indexOf('  var armorLight =');
const end = html.indexOf('  function homeStats(',start);
assert.ok(start>0 && end>start);
const events = [];
let avatar='k-orange', broken=false;
const holder = {
  animate(){}, isConnected:true, querySelector:()=>null,
  appendChild:()=>events.push('attached')
};
const ctx = {
  reducedMotion:{matches:true},document:{hidden:false},navigator:{connection:{}},
  app:{querySelectorAll:()=>[]}, selectedAvatar:()=>({id:avatar,file:'assets/avatars/'+avatar+'.jpg'}),
  async fetch(path) {
    events.push('load');
    assert.ok(read('sw.js').toString().includes("'"+path.replace(/^\.\//,'')+"'"));
    return {ok:true,blob:()=>read(path)};
  },
  URL:{
    createObjectURL(data){
      assert.equal(data.toString('ascii',8,12),'WEBP');
      const anim=data.indexOf(Buffer.from('ANIM'));
      assert.ok(anim>0);
      assert.equal(data.readUInt16LE(anim+12),1,'A single playback only');
      events.push('url');
      return 'blob:portrait';
    },
    revokeObjectURL:url=>events.push('release '+url)
  },
  Image:class {
    async decode(){if(broken) throw Error('Bad image');}
    animate(frames,opts){events.push(opts.duration);return {finished:Promise.resolve()};}
    remove(){events.push('removed');}
  }
};
runInNewContext(html.slice(start,end),ctx);
await ctx.playPortrait(holder);
ctx.reducedMotion.matches=false;
avatar='k-steel';
ctx.document.hidden=true;
await ctx.playPortrait(holder);
ctx.document.hidden=false;
avatar='k-orange';ctx.navigator.connection.saveData=true;
await ctx.playPortrait(holder);
ctx.navigator.connection.saveData=false;ctx.document.hidden=true;
await ctx.playPortrait(holder);
assert.deepEqual(events,[]);
ctx.document.hidden=false;
await ctx.playPortrait(holder);
assert.deepEqual(events,['load','url','attached',3000,'removed','release blob:portrait']);
events.length=0;broken=true;
await ctx.playPortrait(holder);
assert.deepEqual(events,['url','removed','release blob:portrait']);
events.length=0;broken=false;holder.isConnected=false;
await ctx.playPortrait(holder);
assert.deepEqual(events,['load','removed']);
holder.isConnected=true;
events.length=0;
const fetchClip=ctx.fetch;
ctx.copperLoad=null;
let resume;
ctx.fetch=async path=>{
  const response=await fetchClip(path);
  await new Promise(resolve=>{resume=resolve;});
  return response;
};
const first=ctx.playPortrait(holder);
const second=ctx.playPortrait(holder);
await new Promise(resolve=>setImmediate(resolve));
assert.deepEqual(events,['load']);
resume();
await Promise.all([first,second]);
assert.deepEqual(events,['load','removed','url','attached',3000,'removed','release blob:portrait']);
events.length=0;
ctx.copperLoad=null;
ctx.fetch=async()=>({ok:false});
await ctx.playPortrait(holder);
ctx.fetch=fetchClip;
await ctx.playPortrait(holder);
assert.deepEqual(events,['removed','load','url','attached',3000,'removed','release blob:portrait']);
const frames=[];
let cleaned=0;
const node = () => ({
  style:{}, attrs:{},
  setAttribute(k,v){this.attrs[k]=v;},
  getTotalLength:()=>100, getPointAtLength:d=>({x:d,y:d}),
  remove(){cleaned++;}
});
let svg;
ctx.document.createElementNS=()=> {
  const paths=[node(),node(),node()];
  svg={...node(),clientWidth:106,clientHeight:132,
    querySelectorAll:()=>paths, querySelector:node};
  return svg;
};
Object.assign(ctx,{
  window:{},performance:{now:()=>0},getComputedStyle:()=>({objectPosition:'50% 12%'}),
  requestAnimationFrame:cb=>frames.push(cb)
});
const ids=Object.keys(ctx.armorLight);
assert.equal(ids.length,9);
assert.deepEqual(Object.keys(ctx.gorget).sort(),[...ids].sort());
assert.equal(new Set(ids.map(id=>ctx.armorLight[id][2])).size,9,'Each helmet has its own contour');
for (const id of ids) {
  avatar=id;
  const jpeg=read('assets/avatars/'+id+'.jpg');
  const marker=jpeg.indexOf(Buffer.from([0xff,0xc0]));
  const frame=marker<0?jpeg.indexOf(Buffer.from([0xff,0xc2])):marker;
  assert.ok(frame>=0);
  assert.equal(jpeg.readUInt16BE(frame+5),560);
  assert.equal(jpeg.readUInt16BE(frame+7),ctx.armorLight[id][0]);
  events.length=0;
  ctx.playPortrait(holder);
  assert.deepEqual(events,['attached']);
  assert.ok(svg.innerHTML.includes('assets/avatars/'+id+'.jpg'));
  assert.ok(!svg.innerHTML.includes('undefined'));
  assert.ok(svg.attrs.viewBox.split(' ').map(Number).every(Number.isFinite));
  assert.equal(svg.attrs['aria-hidden'],'true');
  frames.shift()(1200);
  assert.equal(svg.style.opacity,1);
  frames.shift()(3000);
  assert.equal(frames.length,0);
}
assert.equal(cleaned,9);
ctx.playPortrait(holder);
ctx.playPortrait(holder);
frames.shift()(100);
assert.equal(cleaned,10);
ctx.reducedMotion.matches=true;
frames.shift()(300);
assert.equal(cleaned,11);
assert.equal(frames.length,0);
console.log('PASS ten single-play portraits, geometry, reduced motion, data saver, stale swaps and decode failure.');
