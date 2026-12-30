import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const parser = html.slice(html.indexOf('  var LBL_KEYS'), html.indexOf('  var lblCanvas'));
const parse = runInNewContext(parser + '\nparseLabel');
const values = text => Object.fromEntries(Object.entries(parse(text).f).map(([k, field]) => [k, field.v]));

assert.deepEqual(values('На 100 г\nЭнергия 418 кДж / 100 ккал\nУглеводы 25 г'), { k: 100, c: 25 });
assert.deepEqual(values('На 100 г\nБелки 4,5 г, жиры 2 г; углеводы 25 г'), { p: 4.5, f: 2, c: 25 });
assert.deepEqual(values('На 100 г   На порцию\nЭнергия 418 кДж / 100 ккал   209 кДж / 50 ккал\nУглеводы 25 г 12,5 г'), { k: 100, c: 25 });
assert.deepEqual(values('Углеводы\n25 г   8%\nСахар 2 г'), { c: 25, su: 2 });
assert.deepEqual(values('Calories 100\nProtein 0 g\nTotal Fat 0 g\nCarbohydrates 25 g'), { k: 100, p: 0, f: 0, c: 25 });
assert.deepEqual(values('На 100 г\nУглеводы 3 г 25 г'), {});
assert.deepEqual(values('Масса нетто 250 г\n100 г\n25%'), {});
assert.equal(parse('На порцию 250 г\nУглеводы 125 г').basis, 'serv');
assert.equal(parse('Serving size 2 pieces (30 g)\nCalories 100').servG, 30);
assert.equal(parse('На порцию 250 мл\nУглеводы 25 г').ml, true);
const cookieLabel = 'На 50 г На 100 г\nКалорийность / 215 ккал 430 ккал\nЭнергетическая ценность 905 кДж 1810 кДж\nБелки 10,0 г 20,0 г\nЖиры 10,0 г 20,0 г\nУглеводы 20,0 г 40,0 г';
assert.deepEqual(values(cookieLabel), { k: 430, p: 20, f: 20, c: 40 });
assert.deepEqual(values('На 100 г На 40 г\nУглеводы 25 г 10 г'), { c: 25 });
assert.deepEqual(values('На 50 г На 100 г\nБелки 10,0 г 200 г'), {});
assert.deepEqual(values('Энергетическая ценность 905 кДж 1810'), {});
assert.deepEqual(values('Углеводы З1 г\nЖиры О,9 г\nБелки5,5г'), {c:31,f:.9,p:5.5});
assert.deepEqual(values('Белки Э,5 г\nЖиры 09r'), {});
// Two-column labels with no "на", and a glare obscuring one of the energy values.
const bottle = 'Пищевая ценность (средние значения) 100 г 330 г\nБелки 9,0 г 30 г\nЖиры 0,15 г 0,5 г\nУглеводы 4,8 г 16 г\nЭнергетическая ценность 800,5 кДж (188,5 ккал)';
assert.deepEqual(values(bottle), {p:9, f:0.15, c:4.8});
assert.deepEqual(values('100 г\nНа 30 г\nБелки 20 г 6 г'), {p:20});
assert.deepEqual(values('100 мл 250 мл\nУглеводы 4 г 10 г'), {c:4});
assert.deepEqual(values('Источник белка 30 г\nМасса нетто 330 г\nСостав: сахар 20 г'), {});

// Synthetic word boxes. Exercise column selection separately from text recognition.
const columns = runInNewContext(parser +
  html.slice(html.indexOf('  function lblColumns('), html.indexOf('  function lblOcrScore(')) +
  '\nlblColumns', {fmtNum: String});
const word = (text,x,y) => ({text, confidence:91, bbox:{x0:x-14,y0:y-8,x1:x+14,y1:y+8}});
const row = (label,a,b,y) => [word(label,44,y),word(a,200,y),word(b,340,y)];
const words = [
  ...row('Ценность','100г','330г',20),
  ...row('Белки','9,0г','30г',60),
  ...row('Жиры','0,15г','0,5г',100),
  ...row('Углеводы','4,8г','16г',140),
  ...row('Энергия','','800,5кДж',180),
  word('(188,5',340,215),word('ккал)',340,235)
];
const table = words => columns([{data:{words}}]);
const numbers = result => Object.fromEntries(Object.entries(result.f).map(([k,field]) => [k,field.v]));
const result = table(words);
assert.equal(result.basis,'serv');
assert.equal(result.servG,330);
assert.deepEqual(numbers(result), {p:30,f:0.5,c:16,k:188.5});
const both = [...words,word('56,55ккал',200,215)];
assert.equal(table(both).basis,'100');
assert.deepEqual(numbers(table(both)), {p:9,f:0.15,c:4.8,k:56.55});
const otherOrder = [ ...row('Наименование','50г','100г',10),
  ...row('Белки','10,0г','20,0г',60), ...row('Жиры','10г','20г',100),
  ...row('Углеводы','20г','40г',140), ...row('Калорийность','215ккал','430ккал',180),
  ...row('Энергия','905кДж','1810кДж',210) ];
assert.deepEqual(numbers(table(otherOrder)), {p:20,f:20,c:40,k:430});
assert.equal(table(otherOrder.slice(3)), null);
assert.equal(table([...both,word('3,5г',200,100)]).basis, 'serv');
assert.equal(table(words.map(w => w.text==='16г' ? {...w,text:'41г'} : w)).f.c,undefined);
// A faint decimal point in one pass and a Cyrillic unit read as a digit in the other.
const faint = otherOrder.map(w => w.text==='20,0г' ? {...w,text:'20,07',confidence:39} : w);
const merged = extra => columns([{data:{words:faint}},{data:{words:extra}}]);
assert.equal(merged([word('200r',340,60)]).f.p.v,20);
assert.equal(merged([word('200r',340,100)]).f.p.v,20.07);
assert.equal(merged([word('20,07г',340,60)]).f.p.v,20.07);
assert.equal(merged([]).f.p.v,20.07);

// The same digit sequence can lose its unit on a second pass. Only accept
// a terminal 7 as a Cyrillic г when a separate pass confirms that same cell.
const oneCarbColumn=words.filter(w=>w.text!=='4,8г');
const asSeven = (text,confidence) => oneCarbColumn.map(w=>w.text==='16г' ? {...w,text,confidence} : w);
const readTwice = extra => columns([{data:{words:oneCarbColumn}},{data:{words:extra}}]);
assert.equal(readTwice(asSeven('167',32)).f.c.v,16);
assert.equal(readTwice(asSeven('167',90)).f.c,undefined);
assert.equal(readTwice(asSeven('167г',18)).f.c,undefined);
const damaged = oneCarbColumn.map(w=>w.text==='(188,5'?{...w,text:'(188;'}:w);
const retry={};
const incomplete=columns([{data:{words:damaged}}],retry);
assert.equal(incomplete.f.k,undefined);
assert.equal(retry.cell.prefix,'188');
assert.ok(retry.cell.x>200 && retry.cell.x<340);
const energy = runInNewContext(html.slice(html.indexOf('  function lblCheckEnergy('),
  html.indexOf('  async function lblRetryEnergy('))+'\nlblCheckEnergy');
const confirm = (...readings) => energy(retry.cell,incomplete.f,readings);
assert.equal(confirm('188.5','188.5').v,188.5);
assert.ok(confirm('188.5','188.5').conf<.7);
assert.equal(confirm('188.5'),null);
assert.equal(confirm('188.7','188.5'),null);
assert.equal(confirm('188','188'),null);
assert.equal(confirm('189.5','189.5'),null);
assert.equal(energy({...retry.cell,kj:[{v:125}]},incomplete.f,['188.5','188.5']),null);
assert.equal(energy(retry.cell,{...incomplete.f,c:{v:50}},['188.5','188.5']),null);
const noUnit={};
columns([{data:{words:damaged.filter(w=>w.text!=='ккал)')}}],noUnit);
assert.ok(!noUnit.cell);
const conflicting={};
columns([{data:{words:damaged.concat(word('179ккал',340,215),word('185ккал',340,215))}}],conflicting);
assert.ok(!conflicting.cell);
// Named serving sizes, per-100 units, two-column ordering and compact table rows.
const portion35 = parse('На 1 порцию (35 г)\nБелки 7 г');
assert.equal(portion35.basis,'serv');
assert.equal(portion35.servG,35);
assert.equal(portion35.f.p.v,7);
const portion250 = parse('Порция 250 мл\nУглеводы 7,5 г');
assert.equal(portion250.basis,'serv');
assert.equal(portion250.ml,true);
assert.equal(portion250.servG,250);
assert.equal(parse('На 100 ml\nБелки 8 г').ml,true);
const splitTable = 'На 100 г / На 1 порцию (25 г)\nБелки 8 г 2 г\nЭнергия 44 ккал 11 ккал';
assert.deepEqual(values(splitTable), {p:8, k:44});
assert.equal(parse(splitTable).columnBasis,'100');
assert.equal(parse(splitTable).servG,25);
assert.equal(parse('На порцию / На 100 г\nБелки 2 8').servG,0);
assert.equal(parse('На порцию / На 100 г\nБелки 2 8').columnBasis,'100');
assert.equal(parse('На 100 мл / На 1 порцию (250 мл)\nБелки 8 г 20 г').servG,250);
assert.equal(parse('Порция: 100 мл\nБелки 8 г').basis,'serv');
const reversedText = 'На 1 порцию (25 г)\nНа 100 г\nБелки 2 8';
assert.deepEqual(values(reversedText),{p:8});
assert.equal(parse(reversedText).columnBasis,'100');
assert.equal(parse(cookieLabel).columnBasis,'100');
assert.equal(parse(bottle).columnBasis,'100');
const compactTable = 'Пищевая ценность 100 г продукта\nбелки, г – 8,0 углеводы, г – 3,0\nЭнергетическая ценность 100 г продукта 44 ккал/187 кДж';
assert.equal(parse('Пищевая ценность 100 г продукта').basisKnown,true);
assert.deepEqual(values(compactTable),{p:8,c:3,k:44});
assert.deepEqual(values('Энергетическая ценность 100 г продукта 44 ккал/187 кДж'),{k:44});
assert.equal(parse('Масса нетто 250 г\n'+compactTable).servG,0);
const packageText = 'КБЖУ НА 1 УПАКОВКУ:\n110 ккал\nБелки 20 г\nЖиры 0 г\nУглеводы 7,5 г\nМАССА НЕТТО: 250 Г';
assert.equal(parse(packageText).servG,250);
assert.equal(parse(packageText).columnBasis,'serv');
assert.deepEqual(values(compactTable+'\n'+packageText),{k:110,p:20,f:0,c:7.5});
assert.deepEqual(values(packageText+'\n'+compactTable),{k:110,p:20,f:0,c:7.5});
assert.deepEqual(values('На 100 г\nБелки 3 г\nЖиры 1 г\nУглеводы 9 г\n65 ккал\nНа 1 упаковку\nЖиры 2 г'),{p:3,f:1,c:9,k:65});
assert.equal(parse('На упаковку\nБелки 12 г').servG,0);
assert.equal(parse('На упаковку белки 12 г').servG,0);
const tinyPortion = 'На порцию (125 г)\nБелки 10 г\nЭнергия 55 ккал';
for (const label of [tinyPortion+'\n'+packageText, packageText+'\n'+tinyPortion]) {
  assert.deepEqual(values(label),{k:110,p:20,f:0,c:7.5});
  assert.equal(parse(label).pack,true);
  assert.equal(parse(label).servG,250);
}
const standard = 'На 100 г\nБелки 8 г\nЖиры 0 г\nУглеводы 3 г\nЭнергия 44 ккал';
assert.deepEqual(values(standard+'\nПорция 250 г'),{p:8,f:0,c:3,k:44});
assert.equal(parse(standard+'\nПорция 250 г').basis,'100');
assert.deepEqual(values(tinyPortion+'\n'+standard+'\n'+packageText),{p:8,f:0,c:3,k:44});
const carton=parse('На 1 упаковку 250 мл\nБелки 20 г\nМасса нетто 260 г');
assert.equal(carton.ml,true);
assert.equal(carton.servG,250);
assert.equal(parse('На упаковку 250 г\nБелки 20 г\nНетто 350 г').servG,0);
assert.deepEqual(values('На порцию / На упаковку\nБелки 5 г'),{});
console.log('Text serving headers and compact tables passed.');
assert.deepEqual(values('Белки 0,\n5 г'),{p:0.5});
function piece(text,x,y) {
  return {text,confidence:90,bbox:{x0:x-5,x1:x+5,y0:y-6,y1:y+6}};
}
const splitCell=[piece('100г',150,10),piece('25г',250,10),piece('Белки',40,50),piece('0,',140,50),piece('7г',152,50)];
assert.equal(table(splitCell).f.p.v,.7);
assert.equal(table([...splitCell.slice(0,3),piece('2',140,50),piece(',',152,50),piece('5г',164,50)]).f.p.v,2.5);
console.log('Nutrition label parser: all fixtures passed.');
