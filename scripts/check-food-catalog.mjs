import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { runInNewContext } from 'node:vm';

const read = file => readFileSync(new URL('../'+file,import.meta.url));
const html = read('index.html').toString();
const sw = read('sw.js').toString();
const block = (start,end) => {
  const pos = html.indexOf(start), stop = html.indexOf(end,pos+1);
  assert.ok(pos>=0 && stop>pos);
  return html.slice(pos,stop);
};
const ix = JSON.parse(read('data/foods/index.json'));
const full = 'data/foods/'+ix.search;
assert.ok(sw.includes("'"+full+"'"));
const calls = [];
let missing = false;
const ctx = {
  window:{DecompressionStream}, DecompressionStream, Response, Blob, TextDecoder,
  fetch: async path => {
    calls.push(path);
    if (missing && path===full) return new Response(null,{status:404});
    return new Response(read(path));
  }
};
runInNewContext(block('  var localDb =', '  function catalogLabel(')+
  block('  var editPrev=', '  function tokMatch('),ctx);
const sample = '0000610209472';
const [table,row] = await Promise.all([ctx.foodTable(),ctx.barcodeRecord(sample)]);
assert.equal(row.k,344);
assert.equal(await ctx.barcodeRecord(sample.slice(1)),row);
assert.equal(await ctx.barcodeRecord('000000000000000000'),null);
assert.deepEqual(calls,['data/foods/index.json',full]);
const parts = {};
for (const part of ix.files) Object.assign(parts,JSON.parse(gunzipSync(read('data/foods/'+part))));
assert.deepEqual(table,parts);
missing=true;
ctx.localDb.data=null;
assert.deepEqual(await ctx.barcodeRecord(sample),row);
missing=false;
assert.deepEqual(await ctx.barcodeRecord(sample),row);
assert.equal(calls.at(-1),full);

// Check the bounded search against an independent unbounded edit distance.
function distance(a,b) {
  let prev=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=0;i<a.length;i++) {
    const next=[i+1];
    for(let j=0;j<b.length;j++) next.push(Math.min(next[j]+1,prev[j+1]+1,prev[j]+Number(a[i]!==b[j])));
    prev=next;
  }
  return prev[b.length];
}
const words=['','а','молоко','млоко','малако','творог','творогом','протеин','whey','milk','яйца','молочный'];
for(const a of words) for(const b of words) for(const limit of [1,2]) {
  const d=distance(a,b), actual=ctx.lev(a,b,limit);
  if(d<=limit) assert.equal(actual,d); else assert.ok(actual>limit);
}
console.log('Food catalogue verified:', Object.keys(table).length, 'entries, shared lookup, fallback, retry and fuzzy matching.');
