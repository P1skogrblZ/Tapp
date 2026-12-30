import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
function section(a,b) {
  const pos=html.indexOf(a), end=html.indexOf(b,pos);
  assert.ok(pos>0 && end>pos,a);
  return html.slice(pos,end);
}
const line=name=>section('  function '+name+'(', '\n');
const ctx={ic:()=>'',MON:['янв','фев','мар','апр']};
runInNewContext([
  ...['pad','pd','esc','fmtShort','fmtDMY','sgn','weightText','fmtInt','fmtK','fmtNum','pctTxt'].map(line),
  section('  function niceStep(', '  function barChart('),
  section('  function barChart(', '\n  }')+'\n  }',
  section('  function trendChart(', '  function strengthPts(')
].join('\n'),ctx);

function read(markup) {
  const i=+markup.match(/data-index="(\d+)"/)[1];
  const pts=JSON.parse(markup.match(/data-pts="([^"]+)"/)[1].replaceAll('&quot;','"'));
  const selected=pts[i];
  assert.ok(markup.includes('cx="'+selected.x+'" cy="'+selected.y+'"/>'));
  assert.ok(markup.includes('class="num">'+selected.value+'</b>'));
  assert.ok(markup.includes('class="cd">'+ctx.pointDate(selected)));
  assert.doesNotMatch(markup,/NaN|undefined|Infinity/);
  return {i,pts,selected};
}
const points=[62,62.25,64.5,50,53,54].map((v,i)=>({
  t:i, date:'2026-02-0'+(i+1),v,exercise:true,technique:i<3?'':'2026-02-04',light:i===4
}));
const key='exercise:Жим';
const show=(p=points,k=key)=>ctx.lineChart(p,'Жим','кг',k);
const {pts,i}=read(show());
assert.equal(i,5);
assert.equal(pts[1].value,'62,25 кг');
assert.equal(pts[2].baseline.diff,2.5);
assert.equal(pts[3].delta,null,'Never compare two techniques');
assert.equal(pts[3].baseline,null);
assert.equal(pts[4].neutral,true,'Light session');
assert.equal(pts[5].neutral,true,'Previous session was light');
assert.equal(pts[5].baseline.diff,4);
ctx.chartDates.set(key,points[2].date);
assert.equal(read(show()).i,2);
assert.equal(read(show(points.slice(2))).i,0);
assert.equal(read(show(points.slice(3))).i,2);
assert.equal(read(show(points,'exercise:Присед')).i,5);
assert.equal(read(show(points.map(p=>({...p,v:p.v*10})))).selected.value,'645 кг');
assert.doesNotMatch(show([points[0]]),/role="slider"|class="chart-step"/);
assert.doesNotMatch(show([{...points[0],x:'<i>raw</i>'}]),/<i>raw/);
assert.match(show(),/aria-valuenow="3"/);
assert.equal(ctx.lineChart([],'Нет','кг'),'');
const week=[0,125,240].map((v,i)=>({...points[i],v,l:String(i+1)}));
ctx.chartDates.set('Объём',week[1].date);
assert.equal(read(ctx.barChart(week,'Объём','кг')).selected.delta,125);
const trend=ctx.trendChart([1,.999,1.001],true,points.map(p=>p.date));
const t=read(trend);
assert.ok(Math.abs(t.pts[2].y-t.pts[1].y)<10,'Fractional change must not fill chart');
assert.equal(t.selected.value,'+0,1%');
assert.ok(trend.includes('>0%</text>'));
console.log('PASS selected chart date, precision, ranges, technique, light sessions, volume and trend.');
