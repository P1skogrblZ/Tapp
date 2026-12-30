// Run with node scripts/check-food-art.mjs from the repository root.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { strict as assert } from 'node:assert';
import vm from 'node:vm';

const html = readFileSync('index.html', 'utf8');
const worker = readFileSync('sw.js', 'utf8');
const block = (start, end) => {
  const pos = html.indexOf(start), last = html.indexOf(end, pos);
  assert.ok(pos >= 0 && last > pos, start);
  return html.slice(pos, last);
};
let stored = '[]';
const ctx = {
  localStorage: {getItem: () => stored}
};
vm.runInNewContext([
  block('  var FOOD_TABLE =', '  var FOODS ='),
  block('  function nrm(', '  function foodMatches('),
  block('  var FOOD_ART_RULES =', '  function diaryPicture(')
].join('\n'), ctx);

const expected = [
  'rice buckwheat oat pasta potato bread bread',
  'breast rawbird chicken breast steak beef pork eggbowl',
  'curd curd yogurt yogurt milk milk yogurt cheese',
  'tuna salmon fish shrimp banana apple orange cucumber tomato broc veg onion',
  'avocado tomato beans beans beans rice buckwheat pasta oat peanut nuts nuts',
  'oil butter honey sugar shaker'
].join(' ').split(' ');
assert.equal(ctx.FOOD_TABLE.length, expected.length);
for (const [i,[name]] of ctx.FOOD_TABLE.entries()) assert.equal(ctx.foodArtKind(name), expected[i], name);

const examples = {
  'Икра из кабачков':'vegetables', 'Баклажанная икра':'vegetables', 'Икра грибная':'mushroom',
  'Куриный рулет':'chicken', 'Рулет с индейкой':'chicken', 'Рыбный рулет':'fish',
  'Рулет с маком':'dessert', 'Цезарь ролл':'wrap', 'Лапша Роллтон':'pasta',
  'Ролл нори с лососем':'sushi', 'Варенец':'milk', 'Морской коктейль':'fish',
  'Банановый йогурт с шоколадом':'yogurt', 'Молочный шоколад':'bar', 'Йогурт греческий 5%':'yogurt',
  'Батончик протеиновый с клубникой':'snackbar', 'Гречка с курицей':'buckwheat',
  'Борщ с говядиной':'soup', 'Каша рисовая на молоке':'rice', 'Творожный сыр':'cheese',
  'МОЛОКО без сахара':'milk', 'Кофе с молоком':'coffee', 'Пельмени со свининой':'dumplings',
  'Масло подсолнечное':'oil', 'Оливковое масло':'oil', 'Пирожное Картошка':'dessert',
  'Яблочный сок':'juice', 'Картофель фри':'fries', 'Пюре из яблок':'apple', 'Пицца пепперони':'pizza',
  'Тунец в собственном соку':'tuna', 'Куриная грудка':'breast','Салат греческий':'salad',
  'Twix':'snackbar', 'Protein bar banana':'snackbar', 'Whey protein':'shaker',
  'Peanut butter':'peanut', 'Eggplant':'vegetables', 'Barley':'grain',
  'Запись вручную':'dish', 'Вручную':'dish','Без названия':'dish',
  'Фирменный 24':'package', 'Барбарис':'package', '__proto__':'package'
};
for (const [name,art] of Object.entries(examples)) assert.equal(ctx.foodArtKind(name),art,name);
assert.equal(ctx.foodArtKeys.length,86);
assert.deepEqual([...ctx.foodArtGroups].sort(), [...ctx.foodArtKeys].sort());
assert.equal(new Set(ctx.foodArtKeys.map(ctx.foodPicture)).size,86);
assert.equal(new Set([0,1,2,3].map(ctx.mealPicture)).size,4);
assert.equal(ctx.mealPicture('custom'),ctx.foodPicture('dish'));
assert.equal(ctx.foodPicture('unknown'),ctx.foodPicture('package'));
assert.equal(ctx.canChooseFoodArt('Вручную'),false);
for (const name of ['foods','market','pantry','meals']) {
  const asset = 'assets/'+name+'-v1.webp';
  assert.ok(html.includes(asset) && worker.includes("'"+asset+"'"),asset);
  assert.equal(readFileSync(asset).subarray(8,12).toString(),'WEBP',asset);
}

stored = 'broken';
assert.equal(ctx.loadFoodArt().size,0);
stored = JSON.stringify([['custom','invalid'],['мой продукт','soup']]);
ctx.foodArtPrefs = ctx.loadFoodArt();
assert.equal(ctx.foodArtPrefs.size,1);
assert.equal(ctx.foodArt(' Мой  продукт '),ctx.foodPicture('soup'));
const long = 'Фирменный '.repeat(8);
ctx.foodArtPrefs.set(ctx.foodArtName(long.slice(0,60)),'fish');
assert.equal(ctx.foodArt(long),ctx.foodPicture('fish'));
assert.equal(ctx.foodArt('"><img onerror=alert(1)>'),ctx.foodPicture('package'));

const catalogue = Object.values(JSON.parse(gunzipSync(readFileSync('data/foods/products.json.gz'))));
let generic = 0;
for (const {n} of catalogue) {
  const kind = ctx.foodArtKind(ctx.foodArtName(n));
  assert.ok(Object.hasOwn(ctx.FOOD_ART,kind),n);
  if (kind==='package') generic++;
}
console.log('Food art: '+expected.length+' staples, '+Object.keys(examples).length+
  ' examples, '+catalogue.length+' catalogue names ('+generic+' generic packages), storage and offline assets passed.');
