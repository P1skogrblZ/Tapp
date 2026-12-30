import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const start=html.indexOf('  function spiritViewport(');
const end=html.indexOf('  function askSpiritTopic(',start);
assert.ok(start>0 && end>start);

const button={hidden:true,firstElementChild:{textContent:''}};
const current={offsetTop:2300}, answer={offsetTop:2390,offsetHeight:120};
const turns=Array.from({length:24},()=>({}));
const rows=turns.slice(0,-1).map((_,i)=>({
  offsetTop:i*100+40,offsetHeight:60,
  previousElementSibling:{offsetTop:i*100,offsetHeight:34,classList:{contains:c=>c==='sp-ask'}}
}));
const feed={
  scrollTop:951,scrollHeight:2600,clientHeight:250,
  querySelector:s=>({'.sp-current':current,'.spirit-answer':answer})[s],
  querySelectorAll:s=>s==='.sp-log .sp-reply'?rows:[]
};
const panel={'.sp-feed':feed,'.sp-current':current,'.sp-latest':button,'.sp-shortcuts':{}};
const ctx={
  window:{},spiritLayout:'chat',spiritTurns:turns,
  spiritPanel:{querySelector:s=>panel[s],classList:{contains:c=>c==='sp-keyboard'}}
};
runInNewContext(html.slice(start,end),ctx);

ctx.rememberSpiritReading();
assert.equal(button.hidden,false);
ctx.revealSpiritReply();
assert.equal(feed.scrollTop,951);
const row=rows[9];
row.offsetTop=960;
ctx.restoreSpiritReading();
assert.equal(feed.scrollTop,971);

// A different appearance hides the log. Old entries can expire in the meantime.
ctx.spiritLayout='tiles';
ctx.scrollSpirit();
assert.equal(feed.scrollTop,0);
ctx.rememberSpiritReading();
turns.shift();
rows.shift();
rows.forEach(r=>{r.offsetTop-=100;r.previousElementSibling.offsetTop-=100;});
ctx.spiritLayout='chat';
ctx.scrollSpirit();
assert.equal(feed.scrollTop,871);

// The same rule applies while reading the question above the reply.
feed.scrollTop=812;
ctx.rememberSpiritReading();
row.previousElementSibling.offsetTop=810;
ctx.restoreSpiritReading();
assert.equal(feed.scrollTop,822);

// If the saved entry itself expired, show the earliest remaining one.
turns.splice(0,9);
rows.splice(0,9);
ctx.restoreSpiritReading();
assert.equal(feed.scrollTop,0);

ctx.spiritReading=null;
ctx.scrollSpirit();
assert.equal(button.hidden,true);
assert.ok(feed.scrollTop<=answer.offsetTop);
assert.ok(feed.scrollTop+feed.clientHeight>=answer.offsetTop+answer.offsetHeight);
console.log('PASS companion reading position, rotation, keyboard, layout changes, expiry and latest reply');
