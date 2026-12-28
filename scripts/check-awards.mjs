import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('../index.html', import.meta.url), 'utf8');
function section(start, end) {
  const i = source.indexOf(start);
  const j = source.indexOf(end, i + start.length);
  assert.ok(i >= 0 && j > i, start);
  return source.slice(i, j);
}
const ctx = vm.createContext({
  state: { prof: {}, sessions: {} }, ui: { sub: 'awards' },
  saveLocal() { ctx.saves++; }, saves: 0,
  render() {}, document: { querySelector() { return null; } }
});
vm.runInContext([
  section('var CRESTS =', 'function awardsBody('),
  section('var AVATARS =', 'var IMG ='),
  section('function setCount(s)', '\n'),
  section('function journeyArmor()', 'function armorCaption()'),
  section('function cleanProf(o)', '\n  }') + '}',
  'function act(a, id) { var b = { dataset: { id: id } }; if(false) {}',
  section("else if (a === 'crest-try'", "else if (a === 'avatarselect')"), '}'
].join('\n'), ctx);

assert.equal(ctx.cleanProf({}).crest, '');
assert.equal(ctx.cleanProf({ crest: '<img>' }).crest, '');
assert.equal(ctx.cleanProf({ crest: 'royal' }).crest, 'royal');
assert.equal(ctx.CRESTS.length, 5);
assert.equal(new Set(ctx.CRESTS.map(c => c.art)).size, 5);
const { sessions, prof } = ctx.state;
sessions['2025-01-02'] = { exercises: [{ sets: [] }] };
for (let d = 0; d <= 20; d++) {
  if (d) sessions['2025-01-' + String(d + 2).padStart(2, '0')] = { exercises: [{ sets: [{}, {}, {}] }] };
  const armor = ctx.journeyArmor();
  assert.equal(armor.days, d);
  assert.equal(armor.tier.at, [0, 3, 8, 20].filter(n => n <= d).pop());
  for (const [id, at] of Object.entries({trail:0, dawn:1, bronze:3, silver:8, royal:20})) {
    ctx.act('crest-try', id);
    const html = ctx.crestRoom(d);
    assert.equal(html.includes('data-act="crest-wear"'), d >= at);
    assert.equal(ctx.wornCrest(d), null);
    const before = ctx.saves;
    ctx.act('crest-wear', id);
    if (d < at) {
      assert.equal(ctx.wornCrest(d), null);
      assert.equal(ctx.saves, before);
      assert.ok(html.includes(d + ' из ' + at));
    } else {
      assert.equal(ctx.wornCrest(d).id, id);
      assert.equal(ctx.saves, before + 1);
      ctx.act('crest-wear', id);
      assert.equal(ctx.wornCrest(d), null);
    }
  }
}
prof.crest = 'royal';
assert.equal(ctx.wornCrest(0), null);
assert.equal(ctx.wornCrest(20).id, 'royal');
console.log('Awards OK: five crests, thresholds, preview, equip/remove, legacy and imported profiles');
