import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const env={renderMemo:null,state:{body:[],sessions:{},pet:{},cal:{},exset:{}},window:{},dayType:()=> 'train',
  localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
  exerciseLabel:name=>name,MM_IDS:[],fmtInt:String,fmtNum:String,fmtShort:String,
  sortedDates:()=>Object.keys(env.state.sessions).sort(),todayStr:()=> '2026-01-02',
  MEALS:[{n:'Завтрак'},{n:'Обед'},{n:'Ужин'}]};
const storage=new Map();
function load(a,b){
  const pos=html.indexOf(a),end=html.indexOf(b,pos);
  assert.ok(pos>0 && end>pos,a);
  runInNewContext(html.slice(pos,end),env);
}
for (const name of ['pad','pd','dstr','addDays','weekStart','setCount','repCount','weightText','ctxOf','nrm','exerciseKey','pl','plural','eK']) {
  load('  function '+name+'(','\n');
}
load('  function techniqueCutoffs(', '  function lineCtx(');
load('  function exVolume(', '  function tonDelta(');
load('  function sessionVolume(', '  function setCount(');
load('  function mealId(v)','  function cleanMealSlots');
load('  var spiritTopics=', '  function spiritComparison(');
load('  var spiritPhrases=', '  function spiritViewport(');
load('  function workoutClosed(', '  function lightSwitch(');
load('  function sizeSpiritField()', '  function spiritLayoutApply()');
assert.equal(Object.keys(env.spiritTopics).length,24);
assert.equal(env.spiritMemory().layout,'chat');
storage.set(env.spiritPref,JSON.stringify({style:'bold',pin:'week'}));
assert.deepEqual({...env.spiritMemory()},{style:'bold',pin:'week',layout:'chat'});
env.spiritMode='fierce';
env.spiritLayout='chat';
env.spiritRemember('chronicle');
assert.deepEqual({...env.spiritMemory()},{style:'fierce',pin:'chronicle',layout:'chat'});
for(const [key,bank] of Object.entries(env.spiritPhrases)){
  const phrases=bank.map(()=>env.spiritPhrase(key));
  assert.equal(new Set(phrases).size,bank.length);
  assert.equal(env.spiritPhrase(key),phrases[0]);
}
const lines=Object.values(env.spiritPhrases).flat();
assert.equal(lines.length,new Set(lines).size);
assert.ok(lines.length>=300);
env.spiritPhraseIndex={};
assert.equal(env.spiritPhrase('quiet'),env.spiritPhrases.quiet[1]);
storage.set('trainlog-voice-active','NaN');
assert.equal(env.spiritPhrase('active'),env.spiritPhrases.active[0]);
for(const mode of Object.keys(env.spiritStyles)) {
  for(const phase of ['rest','active','finished']) assert.ok(env.spiritPhrases[env.spiritTone(mode,phase)].length>=10);
}
const today=env.todayStr(), yesterday=env.addDays(today,-1), journal=env.state.sessions;
assert.equal(env.spiritChronicle(today).rows.length,0);
function session(reps){return {exercises:[{name:'Жим лёжа',sets:[{kg:40,reps}],warm:[{kg:20,reps:15}]}]};}
for(let n=0;n<11;n++)journal[env.addDays(today,-n)]=session(n===0?10:8);
journal['2026-01-03']=session(20);
journal['2025-11-01']={exercises:[{name:'Разминка',sets:[]}]};
let history=env.spiritChronicle(today);
assert.match(history.text,/11 тренировок/);
assert.equal(history.rows.length,3);
assert.equal(history.rows[0].date,today);
assert.match(history.rows[0].notes.join(''),/8 → 10/);
assert.equal(history.rows[1].date,yesterday);
assert.match(history.rows[1].title,/10 тренировок/);
assert.equal(history.rows[2].date,'2025-12-23');
env.state.cal[yesterday]=[{m:'2',n:'Рис',k:120,g:100},{m:'0',n:'Сыр',k:50}];
for (const [q,label] of Object.entries({
  'Сколько повторов сегодня?':'stats','Что я ел на ужин вчера?':'meal:2:yesterday',
  'Моя хроника':'chronicle','Подбери программу на спину':'program','Жим лежа':'exercise:жим лежа',
  'Какой был объём вчера?':'volume:yesterday','Когда была последняя тренировка?':'last',
  'Когда я последний раз ходил в зал?':'last','Когда я последний раз был в зале?':'last',
  'Когда я была в зале?':'last','Когда я тренировалась?':'last','Когда мне в зал?':'next',
  'Я был в зале вчера?':'yesterday',
  'Напомни о тренировке':'reminder','Добавь тренировку в календарь':'reminder',
  'Поставь напоминание на завтра':'reminder','Напомни мой тоннаж за неделю':'volume:week',
  'Завтра в зал?':'tomorrow','Ближайшая тренировка':'next',
  'Оцени мой прогресс':'path','Оцени прогресс за месяц':'path','Прогресс жим лёжа':'exercise:жим лежа:compare',
  'Тоннаж за неделю':'volume:week','Объём за прошлую неделю':'volume:previousWeek','Объём за 30 дней':'volume:month',
  'Как прошла неделя?':'week','Итоги прошлой недели':'previousWeek','А на предыдущей неделе?':'previousWeek',
  'Моя прошлая неделя':'previousWeek','Что я ел вчера?':'mealsBefore','Что завтра?':'tomorrow',
  'Что по еде за неделю?':'food','Дай мотивацию':'motivate','Какие продукты я ем чаще всего?':'usual',
  'Сколько времени в зале?':'time','За тридцать дней':'month','А что ты умеешь?':'help',
  'У меня болит спина':'','Что я делаю чаще всего?':'frequent'
}))assert.equal(env.identifyTopic(q),label,q);
assert.match(env.spiritDaily('stats'),/10 повторов/);
assert.match(env.spiritDaily('volume:yesterday'),/320 кг/);
assert.match(env.spiritDaily('meal:2:yesterday'),/Рис.*120 ккал/);
assert.match(env.spiritExercise('жим лежа').text,/40 кг × 10/);
env.spiritTurns=[{},{}];
for(const topic of ['meals','exercise:жим лежа','volume','time','stats','meal:0']){
  env.spiritTopic=topic;
  assert.equal(env.identifyTopic('А вчера?'),topic==='meals'?'mealsBefore':topic+':yesterday');
}
env.spiritTopic='volume:week';
assert.equal(env.identifyTopic('А неделей раньше?'),'volume:previousWeek');
assert.equal(env.identifyTopic('А за месяц?'),'volume:month');
let report=env.spiritVolumePeriod('week',today);
assert.equal(report.rows.length,5);
assert.equal(report.rows[0].kg,400);
assert.match(report.text,/1\s680 кг.*текущей тренировки/);
assert.match(env.spiritVolumePeriod('previousWeek',today).text,/1\s920 кг/);
assert.match(env.spiritVolumePeriod('month',today).text,/3\s600 кг/);
assert.match(env.spiritVolumePeriod('month','2025-11-02').text,/нет рабочих/);
assert.equal(env.spiritExercise('жим лежа').volume.label,'400 кг');
env.spiritTopic='exercise:жим лежа';
env.spiritFocus=env.spiritExercise('жим лежа');
assert.equal(env.identifyTopic('А до этого?'),'exercise:жим лежа:'+yesterday+':0');
assert.equal(env.spiritCompareSets(env.spiritFocus),null);
journal[today].finished=true;
const compared=env.spiritCompareSets(env.spiritFocus);
assert.deepEqual([compared.before.reps,compared.now.reps],[8,10]);
journal[yesterday].light=true;
assert.equal(env.spiritCompareSets(env.spiritFocus),null);
delete journal[yesterday].light;
journal[yesterday].exercises[0].ctx='machine';
assert.equal(env.spiritAdjacent(env.spiritFocus,-1),'exercise:жим лежа:2025-12-31:0');
delete journal[yesterday].exercises[0].ctx;
journal[yesterday].exercises[0].sets[0].kg=35;
assert.equal(env.spiritCompareSets(env.spiritFocus),null);
journal[yesterday].exercises[0].sets[0].kg=40;
journal[today].exercises[0].sets[0].pain=1;
assert.equal(env.spiritCompareSets(env.spiritFocus),null);
assert.match(env.spiritAnswer('motivate',{}),/дискомфорт/i);
assert.doesNotMatch(env.spiritChronicle(today).rows[0].notes.join(''),/8 → 10/);
const movement=journal[today].exercises[0];
movement.techChanged=true;
assert.equal(env.dayVoice(journal[today],today),'discomfort');
delete movement.sets[0].pain;
delete journal[today].finished;
assert.equal(env.dayVoice(journal[today],today),'technique');
delete movement.techChanged;
journal[today].light=true;
assert.equal(env.dayVoice(journal[today],today),'light');
journal[today].finished=true;
assert.equal(env.dayVoice(journal[today],today),'finished');
assert.equal(env.dayVoice({exercises:[{sets:[],warm:[{}]}]},today),'warm');
env.spiritTopic='motivate';
assert.equal(env.identifyTopic('Ещё фразу'),'motivate');
delete journal[today];
env.dayType=()=> 'rest';
assert.ok(env.spiritPhrases.fierceRest.includes(env.spiritAnswer('motivate',{})));
console.log('PASS companion preferences, phrases, journal queries, follow-ups, rest, discomfort and chronology');

// Model browser callbacks without recording audio or contacting a recognition service.
const field={value:'Какой',maxLength:160};
const controls={'form input,form textarea':field,'.sp-consent':{hidden:true,querySelector:()=>({focus(){}})},
  '.sp-listen':{},'[data-send]':{},'.sp-voice-label':{}};
let last;
const indicator=new Set();
env.window={isSecureContext:true,SpeechRecognition:class {
  constructor(){last=this;}
  start(){}
  stop(){this.onend();}
  abort(){this.aborted=true;}
}};
Object.assign(env,{document:{hidden:false},setTimeout,clearTimeout,spiritPanel:{
  open:true,classList:{toggle(k,on){if(on)indicator.add(k);else indicator.delete(k);}},querySelector:k=>controls[k],querySelectorAll:()=>[]
}});
load('  function spiritField()', "  document.addEventListener('visibilitychange'");
env.dictateSpirit();
assert.equal(controls['.sp-consent'].hidden,false);
assert.equal(last,undefined);
env.speechExplained=true;
env.dictateSpirit();
assert.equal(last.lang,'ru-RU');
assert.deepEqual([...indicator],['listening']);
last.onstart();
assert.ok(indicator.has('mic-ready'));
const oldSpeech=last.onspeechstart;
oldSpeech();
assert.ok(indicator.has('mic-speech'));
last.onspeechend();
assert.ok(!indicator.has('mic-speech'));
const notify=last.onresult;
const event=(transcript,isFinal)=>({results:[{0:{transcript},isFinal}]});
notify(event('был',false));
const endedAudio=last.onaudioend;
endedAudio();
last.onstart();
oldSpeech();
assert.ok(!indicator.has('mic-ready'));
assert.ok(!indicator.has('mic-speech'));
assert.match(controls['.sp-listen'].textContent,/Распознаю/);
assert.equal(field.value,'Какой был');
assert.equal(controls['[data-send]'].disabled,true);
notify(event('был тоннаж?',true));
assert.equal(field.value,'Какой был тоннаж?');
assert.equal(field.readOnly,false);
assert.ok(last.aborted);
assert.equal(env.spiritVoice,null);
assert.equal(indicator.size,0);
env.dictateSpirit();
last.onstart();oldSpeech();endedAudio();
assert.ok(indicator.has('mic-ready'));
assert.ok(!indicator.has('mic-speech'));
notify(event('запоздавшее событие',true));
assert.equal(field.value,'Какой был тоннаж?');
last.onerror({error:'not-allowed'});
assert.equal(indicator.size,0);
assert.match(controls['.sp-listen'].textContent,/микрофону/);
assert.equal(field.value,'Какой был тоннаж?');
env.dictateSpirit();
last.onresult(event('вчера',false));
env.stopSpiritVoice(true);
assert.equal(field.value,'Какой был тоннаж?');
assert.equal(controls['[data-send]'].disabled,false);
env.dictateSpirit();
last.onstart();
last.onresult(event('вчера',false));
last.onaudioend();
env.dictateSpirit();
assert.equal(field.readOnly,false);
assert.equal(field.value,'Какой был тоннаж? вчера');
assert.equal(last.onaudioend,null);
console.log('PASS simulated speech callbacks, opt-in, draft, completion, cancellation and permission denial');
