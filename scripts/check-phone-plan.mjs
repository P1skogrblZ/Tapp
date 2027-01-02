import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8').replaceAll('\r\n','\n');
const snippet=(from,to)=>{
  const start=html.indexOf('  function '+from+'(');
  const end=html.indexOf('\n  function '+to+'(',start);
  assert.ok(start>=0 && end>start,from);
  return html.slice(start,end);
};
const single=name=>html.split('\n').find(line=>line.startsWith('  function '+name+'('));

test('calendar respects moved dates, programs, local time, warm-ups and selection',()=>{
  const state={sessions:{},plan:{week:['train','rest','train','rest','train','rest','rest'],days:{}}};
  const ctx={state,progDayType:d=>d==='2026-12-29'?'train':null};
  runInNewContext([...['pad','pd','dstr','addDays','setCount','wIdx'].map(single),
    snippet('dayType','weekDates'),snippet('upcomingSessions','calPreview')].join('\n'),ctx);
  const now=new Date(2026,11,28,17,59);
  const days=()=>Array.from(ctx.upcomingSessions(now,7,'18:00'));
  assert.deepEqual(days(),['2026-12-28','2026-12-29','2026-12-30','2027-01-01']);
  state.plan.days={'2026-12-29':'rest','2027-01-01':'rest','2027-01-02':'train'};
  assert.deepEqual(days(),['2026-12-28','2026-12-30','2027-01-02']);
  ctx.calDraft={days:7,time:'18:00',excluded:new Set(['2027-01-02'])};
  now.setHours(18,0);
  assert.deepEqual(Array.from(ctx.calSelection(now)),['2026-12-30']);
  state.sessions['2026-12-30']={exercises:[{sets:[],warm:[{kg:10,reps:5}]}]};
  state.sessions['2027-01-02']={exercises:[],finished:true};
  assert.deepEqual(days(),[]);
  assert.deepEqual(Array.from(ctx.upcomingSessions(now,7,'')),[]);
});

test('assistant and calendar agree on the date, skipping started or moved sessions',()=>{
  const state={sessions:{},plan:{week:['train','train','train','rest','train','rest','rest'],days:{}}};
  const ctx={state,progDayType:()=>null,quietSettings:()=>({at:'17:00'}),todayStr:()=> '2026-12-28',
    weekStart:()=> '2026-12-28',sortedDates:()=>Object.keys(state.sessions).sort(),fmtShort:String,WDM:['пн','вт','ср','чт','пт','сб','вс']};
  runInNewContext([...['pad','pd','dstr','addDays','setCount','wIdx'].map(single),
    snippet('dayType','weekDates'),snippet('upcomingSessions','calPreview'),
    snippet('spiritAnswer','spiritChronicle')].join('\n'),ctx);
  const now=new Date(2026,11,28,20,20);
  const ask=()=>{
    const reply={};
    const message=ctx.spiritAnswer('next',reply);
    if(reply.date)assert.ok(message.includes(reply.date));
    return reply.date;
  };
  assert.equal(ask(),'2026-12-28');
  const reminder={};
  ctx.spiritAnswer('reminder',reminder,'Напомни о тренировке завтра');
  assert.equal(reminder.date,'2026-12-29');
  const later={};
  ctx.spiritAnswer('reminder',later,'Добавь в календарь тренировку послезавтра');
  assert.equal(later.date,'2026-12-30');
  ctx.calDraft=ctx.newCalendarDraft(ask(),now);
  assert.equal(ctx.calDraft.time,'20:55');
  assert.deepEqual([...ctx.calSelection(now)],['2026-12-28']);
  now.setHours(20,55);
  assert.deepEqual([...ctx.calSelection(now)],[],'Do not silently substitute tomorrow');
  state.sessions['2026-12-28']={exercises:[{warm:[{kg:10,reps:5}],sets:[]}]};
  assert.equal(ask(),'2026-12-29');
  state.plan.days['2026-12-29']='rest';
  assert.equal(ask(),'2026-12-30');
  state.sessions['2026-12-30']={exercises:[],finished:true};
  assert.equal(ask(),'2027-01-01');
  state.plan.week.fill('rest');
  assert.equal(ask(),undefined);
  const none={};
  assert.match(ctx.spiritAnswer('reminder',none,'Напомни о тренировке завтра'),/нет предстоящей тренировки/);
  assert.equal(none.date,undefined);
});

test('preview names the retained record, even when a backup has different values',()=>{
  const ctx={};
  runInNewContext(snippet('sameRecord','mergeSingleRecord'),ctx);
  const local={date:'2026-12-27',kg:75.5},incoming={date:local.date,kg:74.5};
  const array=ctx.mergeArrayRecords('Вес',[local],[incoming],x=>x.date,x=>String(x.kg));
  assert.equal(array.value[0],local);
  assert.deepEqual(Array.from(array.conflict),['75.5']);
  const map=ctx.mergeMapRecords('Настройки',{x:'current'},{x:'backup'},(key,value)=>value);
  assert.deepEqual(Array.from(map.conflict),['current']);
  assert.equal(map.value.x,'current');
});

test('revoked notification permission is visible instead of saved time',()=>{
  const ctx={Notification:{permission:'denied'}};
  runInNewContext(snippet('notifyTitle','showOfflineState'),ctx);
  assert.match(ctx.notifyTitle({at:'09:00'}),/нет разрешения/);
  ctx.Notification.permission='granted';
  assert.match(ctx.notifyTitle({at:'09:00'}),/09:00/);
});
test('calendar warns when an advance reminder for the next day has already passed',()=>{
  const ctx={state:{sessions:{},plan:{week:Array(7).fill('train'),days:{}}},
    progDayType:()=>null,quietSettings:()=>null,fmtDMY:String,fmtShort:String,
    WDM:Array(7).fill('День'),ic:()=>'',pluralWork:()=> 'тренировки'};
  runInNewContext([...['pad','pd','dstr','addDays','setCount','wIdx'].map(single),
    snippet('dayType','weekDates'),snippet('upcomingSessions','calendarCard')].join('\n'),ctx);
  const now=new Date(2026,11,31,23,50);
  ctx.calDraft=ctx.newCalendarDraft('2027-01-01',now);
  ctx.calDraft.time='00:10';
  assert.match(ctx.calPreview(now),/Время напоминания уже прошло \(2026-12-31, 23:40\)/);
  ctx.calDraft.days=7;
  assert.match(ctx.calPreview(now),/Время напоминания.*прошло/);
  ctx.calDraft.excluded.add('2027-01-01');
  assert.doesNotMatch(ctx.calPreview(now),/прошло/);
  ctx.calDraft.excluded.clear();
  for(const alarm of [null,0,10]){
    ctx.calDraft.alarm=alarm;
    assert.doesNotMatch(ctx.calPreview(now),/прошло/);
  }
  ctx.calDraft.alarm=30;
  const before=new Date(2026,11,31,23,39);
  assert.doesNotMatch(ctx.calPreview(before),/прошло/);
  ctx.calDraft.time='23:59';
  assert.match(ctx.calPreview(now),/Время напоминания.*прошло/);
});
