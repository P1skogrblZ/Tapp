import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const code = readFileSync(new URL('../data/label-badges.js', import.meta.url), 'utf8');
const internal = code.replace('window.TappLabelBadges={', 'window.TappLabelBadges={resolve,caption,weight,readTiles,');
const document = { createElement:()=>({getContext:()=>({drawImage(){},getImageData:()=>({data})})}) };
const {locate,readTiles,caption,weight,resolve} = runInNewContext(internal + '\nwindow.TappLabelBadges', {document,window:{}});
const width=400, height=500, data=new Uint8ClampedArray(width*height*4).fill(255);
function block(x,y) {
  for(let i=0;i<70;i++) for(let j=0;j<52;j++) {
    if(j>4 && j<47 && (i>12 && i<35 || i>41 && i<56)) continue;
    const pos=((y+i)*width+x+j)*4;
    data[pos]=10; data[pos+1]=60; data[pos+2]=220;
  }
}
block(222,20); block(20,40); block(83,43); block(18,122);
assert.equal(locate({width,height}),null);
block(81,125);
const grid=locate({width,height});
assert.equal(grid.cells.length,4);
assert.ok(Math.abs(grid.slope-3/63)<.0001);
assert.deepEqual(Array.from(grid.cells,c=>c.x),[46,109,44,107]);
assert.equal(weight('На 100 г'),null);
assert.equal(weight('НЕТТО 1257'),null);
assert.equal(weight('Масса нетто: 230,5 г').amount,230.5);
assert.equal(weight('НЕТТО: 200 мл').ml,true);
const word=(text,i)=>({text,bbox:{x0:20,x1:50,y0:40+100*i,y1:90+100*i}});
const rows=readTiles({words:[word('45',0),word('5',1),word('2,5',3)]},100,false);
assert.deepEqual(Array.from(rows),[45,5,null,2.5]);
const keys=['ККАЛ','БЕЛКИ','ЖИРЫ','УГЛЕВ.'].map(caption);
const f=[110,20,0,7.5];
const pack=resolve([keys,keys],[f,f],weight('НЕТТО: 250 Г'));
assert.equal(pack.basis,'serv');
assert.equal(pack.servG,250);
assert.equal(pack.f.f.v,0);
assert.equal(pack.f.c.v,7.5);
assert.equal(resolve([keys],[rows],null).f.f,undefined);
assert.equal(resolve([keys],[f],null).servG,0);
assert.equal(resolve([keys],[f],weight('Нетто: 12 г')).servG,0);
assert.equal(resolve([keys],[f,[110,20,0,75]],null).f.c,undefined);
assert.equal(resolve([keys],[[110,20,0,75]],null),null);
const lostPoint=[110,20,null,75];
assert.equal(resolve([keys,keys],[lostPoint,lostPoint],weight('Нетто: 250 г')),null);
assert.equal(resolve([keys],[[110,20,null,7.5]],null).f.c.v,7.5);
assert.equal(resolve([keys],[f],null).f.p.conf<.7,true);
const other=resolve([['c','p','k','f']],[[22,4,140,4]],weight('net 120 g'));
assert.deepEqual([other.f.k.v,other.f.p.v,other.f.f.v,other.f.c.v],[140,4,4,22]);
assert.equal(resolve([keys, ['k','c','f','p']],[f],null),null);
console.log('Package panel detection, OCR positions, units and contradictory values passed.');
