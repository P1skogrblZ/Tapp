import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const ctx = {};
runInNewContext(html.slice(html.indexOf('  var LB = ['),html.indexOf('  var scan = {')),ctx);

// EAN-8, 96385074. Test modules are independent of the app's run-length table.
const bars = '101'+'0001011'+'0101111'+'0111101'+'0110111'+'01010'+
  '1001110'+'1110010'+'1000100'+'1011100'+'101';
const stripe = pattern => Array.from('000000000'+pattern+'000000000',
  bit=>Array(4).fill(bit==='1' ? 45 : 207)).flat();
const row = stripe(bars);
assert.equal(ctx.decodeRow(row),'96385074');
assert.equal(ctx.decodeRow(row.slice().reverse()),'96385074');
assert.equal(ctx.decodeRow(stripe(bars.slice(0,-10)+'1001110'+'101')),null);
assert.equal(ctx.decodeRow(row.slice(0,170)),null);
assert.equal(ctx.decodeRow(Array(400).fill(127)),null);
for (const reversed of [false,true]) {
  const asymmetric = row.concat(Array(58).fill(207)), span = {};
  assert.equal(ctx.decodeRow(reversed ? asymmetric.reverse() : asymmetric,span),'96385074');
  assert.deepEqual(span,{start:36+(reversed?58:0),end:304+(reversed?58:0)});
}
const rejected = {};
assert.equal(ctx.decodeRow(stripe(bars.slice(0,-10)+'1001110'+'101'), rejected),null);
assert.deepEqual(rejected,{});
// No global threshold separates black and white under this gradient.
const shaded=row.map((v,i)=>Math.round(20+154*i/row.length+(v===45?0:60)));
assert.equal(ctx.decodeRow(shaded),'96385074');
assert.equal(ctx.decodeRow(shaded.slice().reverse()),'96385074');
assert.equal(ctx.decodeRow(shaded.slice(95)),null);
const width=row.length,height=180,data=new Uint8ClampedArray(width*height*4).fill(255);
for(let y=133;y<141;y++) row.forEach((value,x)=>{
  const at=(y*width+x)*4;
  data.fill(value,at,at+3);
});
assert.equal(ctx.decodeEAN({width,height,data},true),'96385074');
// The guide may contain a rotated code or a thin band of bars at an angle.
const upright=new Uint8ClampedArray(data.length).fill(255);
const tilted=new Uint8ClampedArray(data.length).fill(255);
row.forEach((value,x)=>{
  for(let n=-4;n<=4;n++){
    const offset=(90+n+x*height)*4;
    upright.fill(value,offset,offset+3);
    const y=Math.round((height-1)/2+(x-width/2)/6)+n;
    const at=(y*width+x)*4;
    tilted.fill(value,at,at+3);
  }
});
assert.equal(ctx.decodeEAN({width:height,height:width,data:upright},false,true),'96385074');
const tiltTrace={}, verticalTrace={};
assert.equal(ctx.decodeEAN({width,height,data:tilted},false,false,tiltTrace),'96385074');
assert.equal(ctx.decodeEAN({width:height,height:width,data:upright},false,true,verticalTrace),'96385074');
assert.deepEqual(Array.from(tiltTrace.points,p=>p.x),[36,304]);
assert.ok(tiltTrace.points[0].y<tiltTrace.points[1].y);
assert.deepEqual(Array.from(verticalTrace.points,p=>p.y),[36,304]);
assert.equal(verticalTrace.points[0].x,verticalTrace.points[1].x);
assert.equal(ctx.checkOK(Array.from('4620262301323',Number)),true);
assert.equal(ctx.checkOK(Array.from('4620262301324',Number)),false);

// A landscape camera in a portrait viewfinder uses object-fit: cover.
const frame = runInNewContext(html.slice(html.indexOf('  function scanFrame('),
  html.indexOf('  async function barcodePhoto(')) + '\nscanFrame');
const rect = (left,top,width,height) => ({getBoundingClientRect:()=>({left,top,width,height})});
const video = {...rect(0,60,360,540),videoWidth:1920,videoHeight:1080};
const guide = rect(20,180,320,240);
let crop;
const canvas = {getContext:()=>({drawImage:(_video,...args)=>{crop=args.slice(0,4);}})};
const trace={};
assert.equal(frame(video,guide,canvas,false,false,trace),true);
assert.ok(Math.abs(trace.left*360-20)<.01 && Math.abs(trace.top*540-120)<.01);
assert.ok(Math.abs(trace.width*360-320)<.01 && Math.abs(trace.height*540-240)<.01);
assert.deepEqual(crop,[640,240,640,480]);
assert.equal(frame(video,guide,canvas,true),true);
assert.ok(crop[0]<640 && crop[1]<240 && crop[0]+crop[2]>1280 && crop[1]+crop[3]>720);
assert.equal(frame({...video,videoWidth:0},guide,canvas,true),false);
const portrait = {...video,videoWidth:720,videoHeight:1080};
assert.equal(frame(portrait,rect(0,60,360,540),canvas,true),true);
assert.deepEqual(crop,[0,0,720,1080]);
assert.equal(frame(video,guide,canvas,false,true),true);
assert.ok(crop[2]>640 && crop[3]>480);
assert.ok(crop[0]>=0 && crop[1]>=0 && crop[0]+crop[2]<=1920 && crop[1]+crop[3]<=1080);
const draw={};
runInNewContext(html.slice(html.indexOf('  function nativeCodePoints('),html.indexOf('  async function barcodePhoto(')),draw);
const ink=[], appended=[];
const screen={appendChild:c=>appended.push(c)};
const pen={beginPath(){},moveTo:(x,y)=>ink.push([x,y]),lineTo:(x,y)=>ink.push([x,y]),closePath:()=>ink.push('close'),stroke(){}};
const shot={width:500,height:300,style:{},setAttribute(){},getContext:()=>pen};
const paint=points=>draw.showBarcodeTrace(screen,shot,{...trace,points});
for (const points of [draw.nativeCodePoints({}),[],[{x:0,y:0},{x:501,y:1}],[null,null],[{x:10,y:15},{x:10,y:15}]]) paint(points);
assert.deepEqual(appended,[]);
paint(draw.nativeCodePoints({boundingBox:{x:5,y:8,width:300,height:100}}));
assert.deepEqual(ink,[[5,8],[305,8],[305,108],[5,108],'close']);
ink.length=0;
paint(tiltTrace.points);
assert.equal(ink.length,2);
assert.equal(appended.length,2);
assert.equal(shot.className,'scan-hit');
assert.equal(shot.style.width,trace.width*100+'%');
console.log('Barcode: shading, angle, rotation, crop, reverse, clipping, checksum and detected coordinates passed.');

const camera={navigator:{mediaDevices:{}},document:{createElement:()=>({})},
  setTimeout:callback=>callback(),stopScan:()=>{camera.stopped=true;},
  lblSetCanvas:canvas=>{camera.selected=canvas.id;},lblQuality:canvas=>canvas.quality};
runInNewContext(html.slice(html.indexOf('  function setupScanLight('),html.indexOf('  function foodCameraOpen(')),camera);
const caption={}, light={isConnected:true,setAttribute(key,v){this[key]=v;},getAttribute(key){return this[key];}};
let lamp=false;
const track={
  getCapabilities:()=>({torch:true,focusMode:['continuous']}),
  getSettings:()=>({torch:lamp}),
  async applyConstraints({advanced}) {
    for(const entry of advanced)if('torch' in entry)lamp=entry.torch;
  }
};
camera.setupScanLight(track,light,caption);
await light.onclick();
assert.equal(lamp,true);
assert.equal(light['aria-pressed'],'true');
await light.onclick();
assert.equal(lamp,false);
assert.equal(light['aria-pressed'],'false');
for(const broken of [
  {...track,getCapabilities:()=>({torch:false})},
  {...track,async applyConstraints(){throw Error('not supported');}},
  {...track,async applyConstraints(){}}
]){
  caption.textContent='';
  camera.setupScanLight(broken,light,caption);
  await light.onclick();
  assert.equal(light['aria-pressed'],'false');
  assert.match(caption.textContent,/фонарик/i);
  assert.equal(light.disabled,false);
}
const overlay={isConnected:true,classList:{contains:()=>false}}, read={disabled:false};
let i=0;
camera.scanFrame=(video,frame,canvas)=>{
  canvas.id=i;
  canvas.quality={sharp:[15,80,40][i++],mean:120};
  return true;
};
await camera.labelCapture(overlay,{readyState:2},{},read,caption);
assert.equal(camera.selected,1);
assert.ok(camera.stopped);
camera.stopped=false;
read.disabled=false;
camera.selected=null;
camera.scanFrame=()=>{overlay.isConnected=false;return false;};
await camera.labelCapture(overlay,{readyState:2},{},read,caption);
assert.equal(camera.selected,null);
assert.equal(camera.stopped,false);
console.log('Camera: torch state, unsupported/ignored constraints, sharpest frame and cancellation passed.');
