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
console.log('Nutrition label parser: all fixtures passed.');
