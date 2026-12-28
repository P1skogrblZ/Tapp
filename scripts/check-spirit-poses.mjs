import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = file => readFileSync(new URL('../' + file, import.meta.url));
const html = read('index.html').toString(), sw = read('sw.js').toString();
const avatars = html.slice(html.indexOf('  var AVATARS = ['), html.indexOf('  function selectedAvatar('));
const ids = [...avatars.matchAll(/id: '([kq]-[a-z]+)'/g)].map(m => m[1]);
assert.equal(new Set(ids).size, 10);
const img = { getAttribute() { return this.src; } };
const scene = { dataset: {}, style: { setProperty() {} }, querySelector: () => img };
const env = {
  state: { pet: {} }, currentTheme: () => 'stone',
  spiritPanel: { querySelector: selector => selector === '.spirit-scene' ? scene : {} }
};
runInNewContext(html.slice(html.indexOf('  function spiritStance('), html.indexOf('  // Each response bank advances')), env);
for (const id of ids) {
  env.state.pet.id = id;
  for (const [topic, reaction, pose, fallback] of [
    ['week', {}, 'journal', 'thought'],
    ['records', { proud: true }, 'victory', 'standing'],
    ['records', {}, 'thought'],
    ['today', { rest: true }, 'perch'],
    ['today', {}, 'standing']
  ]) {
    env.spiritPose(topic, reaction);
    const file = './assets/avatars/' + id + '-' + pose + '-v1.' + (fallback ? 'webp' : 'png');
    assert.equal(img.src, file);
    assert.ok(read(file).length > 1000, file);
    assert.ok(sw.includes(file.slice(2)), 'Missing offline pose ' + file);
    if (fallback) {
      img.onerror();
      assert.equal(img.src, env.spiritPortrait(fallback));
      assert.equal(img.onerror, null);
    }
  }
}
console.log('PASS 10 companions, 5 poses, offline assets and image fallback');
