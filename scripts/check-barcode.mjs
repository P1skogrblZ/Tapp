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
const width=row.length,height=180,data=new Uint8ClampedArray(width*height*4).fill(255);
for(let y=133;y<141;y++) row.forEach((value,x)=>{
  const at=(y*width+x)*4;
  data.fill(value,at,at+3);
});
assert.equal(ctx.decodeEAN({width,height,data},true),'96385074');
assert.equal(ctx.checkOK(Array.from('4620262301323',Number)),true);
assert.equal(ctx.checkOK(Array.from('4620262301324',Number)),false);
console.log('Barcode: EAN scanlines, off-centre, reverse, clipping and checksum passed.');
