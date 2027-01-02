import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8').replaceAll('\r','');
const today='2026-01-03', prev='2026-01-02';
function fixture(){
  const store=new Map();
  const e={store,localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},
    todayStr:()=>today,state:{sessions:{},pet:{},cal:{},foodClosed:{},goals:{kcal:2400},plan:{week:Array(7).fill('train'),days:{}}},
    DATE_RE:/^\d{4}-\d{2}-\d{2}$/,progAt:()=>null,progDayType:()=>null,ic:()=>'',fmtShort:String,
    spiritMode:'quiet',spiritTopic:'today',spiritTurns:[],renderMemo:null,window:{},MM_IDS:[],cyInfo:()=>({})};
  function block(start,end) {
    const pos=html.indexOf('  '+start), stop=html.indexOf('  '+end,pos+1);
    assert.ok(pos>0 && stop>pos,start);
    runInNewContext(html.slice(pos,stop),e);
  }
  for(const name of ['defaultPlan','pad','pd','dstr','addDays','weekStart','setCount','plural','pl','eK','eP','eF','eC','wIdx','fmtInt']) {
    const pos=html.indexOf('  function '+name+'(');
    runInNewContext(html.slice(pos,html.indexOf('\n',pos)),e);
  }
  block('function sortedDates(','function exVolume(');
  block('function dayType(','function niceStep(');
  block('function cycleLight(','function lightExercise(');
  block('var RANKS =','function allStats(');
  block('var AWARDS =','function earnedIds(');
  block('function foodPeriod(','function foodMonth(');
  block('var spiritPhrases=','function spiritViewport(');
  block('var quietKey=','function updateQuiet(');
  return e;
}
const session=n=>({exercises:[{name:'Прошлое упражнение',warm:[],sets:Array(n).fill({kg:10,reps:9})}]});

test('Workout questions use local time and actual schedule, including moved sessions, warm-up, pause and skipped reminders',()=>{
  const e=fixture(), s=e.state;
  const time=(h,m=0)=>new Date(2026,0,3,h,m);
  const prompt=(t,q=null)=>e.openingCheck(t,e.spiritChecks(),q);
  s.plan=e.defaultPlan();
  assert.equal(prompt(time(19)),''); // no prior journal and no explicit plan
  s.plan.week[0]='train';
  assert.equal(prompt(time(19)),'evening'); // personal weekly schedule, before the first session
  s.plan=e.defaultPlan();
  s.plan.days[today]='train';
  assert.equal(prompt(time(18,59)),'');
  assert.equal(prompt(time(19)),'evening');
  assert.equal(prompt(time(19),{at:'20:00'}),'');
  assert.equal(prompt(time(20),{at:'20:00',skip:today}),'');
  for(const sample of [session(1),{...session(0),t0:1},{...session(0),finished:true},{...session(0),dur:1}]){
    s.sessions[today]=sample;
    assert.equal(prompt(time(20)),'');
  }
  s.sessions[today]=session(0);
  s.sessions[today].exercises[0].warm=[{}];
  assert.equal(prompt(time(19)),'');
  delete s.sessions[today];
  s.pet.pause=today;
  assert.equal(prompt(time(19)),'');
  delete s.pet.pause;
  s.plan.days[today]='rest';
  s.plan.days[prev]='train';
  assert.equal(prompt(time(10)),'yesterday');
  e.progAt=()=>({w:1,wi:0});
  e.progDoneMap=()=>({'1|0':{date:'2026-01-01'}});
  assert.equal(prompt(time(10)),'');
});

test('Food questions wait for completion. Compare only the chosen day, with no diary mutation',()=>{
  const e=fixture(), s=e.state;
  s.plan.week.fill('rest');
  const prompt=h=>e.openingCheck(new Date(2026,0,3,h),e.spiritChecks(),null);
  assert.equal(prompt(21),'');
  s.cal[today]=[1500];
  assert.equal(prompt(19),'');
  assert.equal(prompt(20),'meal');
  const before=JSON.stringify(s);
  for(const mode of ['quiet','story','fierce','bold','strict']){
    e.spiritMode=mode;
    assert.doesNotMatch(e.spiritCheckAnswer('meal',{}),/900|ниже|выше|хули/i);
    const msg=e.spiritCheckAnswer('full',{});
    assert.match(msg,/900 ккал ниже/);
    if(mode==='strict') assert.match(msg,/ставил цель/);
    else assert.doesNotMatch(msg,/бля|хули/i);
  }
  assert.equal(JSON.stringify(s),before);
  s.foodClosed[today]=true;
  s.cal[today]=[2700];
  assert.match(e.spiritCheckAnswer('meal',{}),/300 ккал выше/);
  s.cal[today]=[2401];
  assert.match(e.spiritCheckAnswer('meal',{}),/Близко/);
  s.cal[prev]=[400];
  assert.doesNotMatch(e.spiritDaily('meals'),/Белки — 0/);
  assert.match(e.spiritAnswer('food',{}),/завершено — 1.*2\s401/);
  s.goals.kcal=0;
  assert.equal(prompt(21),'');
  assert.match(e.spiritCheckAnswer('meal',{}),/не задана/);
});

test('Remembering answers is opt-in. Context lasts seven dates, no input strings stored',()=>{
  const e=fixture();
  e.spiritCheckAnswer('busy',{});
  assert.equal(e.store.has(e.checkKey),false);
  e.saveSpiritChecks({remember:true});
  e.spiritAnswer('check:busy',{},'Личный текст');
  e.spiritCheckAnswer('portions',{});
  assert.equal(e.spiritChecks().gymReason.id,'busy');
  assert.equal(e.spiritChecks().foodReason.id,'portions');
  assert.ok(!e.store.get(e.checkKey).includes('Личный'));
  e.todayStr=()=>e.addDays(today,6);
  assert.equal(e.spiritChecks().gymReason.id,'busy');
  e.todayStr=()=>e.addDays(today,7);
  assert.equal(e.spiritChecks().gymReason,null);
  assert.equal(JSON.parse(e.store.get(e.checkKey)).gymReason,null);
  e.saveSpiritChecks({remember:true,foodReason:{id:'evil',date:e.todayStr()}});
  assert.equal(e.spiritChecks().foodReason,null);
});

test('Daily task derives XP and medals from real sets, even with journal history older than 1500 days',()=>{
  const e=fixture(), s=e.state;
  s.sessions['2020-01-01']=session(1);
  s.sessions['2026-01-01']=session(1);
  s.sessions[prev]=session(1);
  s.sessions['2026-01-04']=session(1);
  s.sessions[today]=session(0);
  s.sessions[today].exercises[0].warm=[{}];
  assert.equal(e.dayXP(today),0);
  assert.match(e.spiritQuest(today,{}),/30 XP/);
  s.sessions[today]=session(1);
  const xp=e.totalXP(), reaction={};
  assert.match(e.spiritQuest(today,reaction),/30 XP/);
  assert.match(reaction.quest,/Серия 7/);
  assert.equal(e.streakInfo().n,3);
  assert.equal(e.totalXP(),xp);
  s.sessions[today]=session(2);
  assert.equal(e.dayXP(today),40);
  s.sessions[today]=session(0);
  s.plan.days[today]='rest';
  const rest={};
  assert.match(e.spiritQuest(today,rest),/отдыха/);
  assert.ok(!rest.choices.some(c=>c[0]==='journal'));
  assert.equal(e.streakInfo().n,2);
});
