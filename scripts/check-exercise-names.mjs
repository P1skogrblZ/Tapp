import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('../data/exercise-names-ru.js', import.meta.url), 'utf8');
const context = { window: {} };
vm.runInNewContext(source, context);
const names = context.window.TappExerciseNamesRu;
assert.ok(Object.keys(names).length > 0);
for (const [original, label] of Object.entries(names)) {
  assert.match(label, /[А-Яа-яЁё]/, original);
  assert.doesNotMatch(label, /^\d+(?:\s|$)/, original);
}
assert.equal(names['archer pull ups'], names['archer pull up']);
assert.equal(names['dumbbell twisting bench press'], 'Жим гантелей лёжа с разворотом кистей');
console.log('Russian labels verified:', Object.keys(names).length);
