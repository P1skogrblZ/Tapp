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
console.log('Nutrition label parser: all fixtures passed.');
