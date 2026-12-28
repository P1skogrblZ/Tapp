import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, symlinkSync, unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, relative, isAbsolute, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseEnv} from 'node:util';

const services = fileURLToPath(new URL('.', import.meta.url));
const project = realpathSync.native(join(services, '..'));
const tmp = realpathSync.native(tmpdir());
const rel = relative(project, tmp);
assert.ok(isAbsolute(rel) || rel === '..' || rel.startsWith('..' + sep), 'Tests require tmpdir outside the project');

function sandbox(t) {
  const home = mkdtempSync(join(tmp, 'Tapp test #'));
  t.after(() => rmSync(home, {recursive:true, force:true}));
  const env = {...process.env, HOME:home, USERPROFILE:home};
  for (const key of Object.keys(env)) {
    if (/^(PUSH_|CHAT_|TAPP_|NODE_OPTIONS$)/i.test(key)) delete env[key];
  }
  const node = (...args) => spawnSync(process.execPath, args, {cwd:services, env, encoding:'utf8'});
  // Never run setup with the default path unless the child sees the isolated home.
  const check = node('-e', "process.exitCode = require('node:os').homedir() === process.env.HOME ? 0 : 1");
  assert.equal(check.status, 0);
  const setup = (...args) => node('setup-push.mjs', ...args);
  return {home, env, node, setup};
}

test('invalid or absent contact cannot create settings', t => {
  const {home, setup} = sandbox(t);
  assert.equal(setup().status, 1);
  for (const contact of ['mailto:', 'mailto:@example.org', 'mailto:a@b', 'mailto:a..b@example.org',
    'mailto:me@example.org\nPORT=9000', 'http://example.org', 'https://', 'https:///example.org',
    'https://name:password@example.org', 'https://exa mple.org']) {
    assert.equal(setup('--contact', contact).status, 1);
  }
  assert.deepEqual(readdirSync(home), []);
});

test('reject project paths, including a junction or symlink to the project', t => {
  const {home, setup} = sandbox(t);
  const link = join(home, 'alias');
  symlinkSync(project, link, process.platform === 'win32' ? 'junction' : 'dir');
  try {
    for (const dir of [project, join(link, 'services')]) {
      // Existing destinations ensure a regression cannot write secrets to the project.
      const result = setup('--contact','mailto:me@example.org','--dir',dir);
      assert.equal(result.status, 1);
      assert.match(result.stderr, /пределами проекта/);
    }
  } finally { unlinkSync(link); }
});

test('default path, private files, server startup with --env-file and safe repeat', t => {
  const {home, node, setup} = sandbox(t);
  const dir = join(home, '.tapp');
  const file = join(dir, 'push.env');
  const contact = 'mailto:owner+push@example.org';
  const first = setup('--contact', contact);
  assert.equal(first.status, 0);
  const contents = readFileSync(file, 'utf8');
  const values = parseEnv(contents);
  assert.equal(values.PUSH_CONTACT, contact);
  assert.equal(values.TAPP_DB, join(dir, 'reminders.sqlite'));
  assert.ok(values.PUSH_PRIVATE && values.PUSH_PUBLIC);
  assert.ok(!(first.stdout + first.stderr).includes(values.PUSH_PRIVATE));
  if (process.platform !== 'win32') {
    assert.equal(statSync(dir).mode & 0o077, 0);
    assert.equal(statSync(file).mode & 0o077, 0);
  } else {
    const exe = join(process.env.SystemRoot, 'System32', 'icacls.exe');
    const acl = execFileSync(exe, [file], {encoding:'utf8', windowsHide:true});
    const entries = acl.split(/\r?\n/).filter(line => line.includes(':('));
    assert.equal(entries.length, 1);
    assert.ok(entries[0].trim().endsWith('(I)(F)'));
  }
  const launched = node('--env-file=' + file, '--input-type=module', '-e', [
    "import webpush from 'web-push'",
    "import {makeService} from './server.mjs'",
    "const env = process.env",
    "webpush.setVapidDetails(env.PUSH_CONTACT, env.PUSH_PUBLIC, env.PUSH_PRIVATE)",
    "const {server} = makeService(env)",
    "server.listen(0, '127.0.0.1', () => server.close())"
  ].join(';'));
  assert.equal(launched.status, 0);
  assert.ok(statSync(values.TAPP_DB).size > 0);
  const second = setup('--contact', 'https://example.org/contact');
  assert.equal(second.status, 1);
  assert.ok(readFileSync(file,'utf8') === contents);
  assert.ok(!(second.stdout + second.stderr).includes(values.PUSH_PRIVATE));
});

test('explicit PUSH_CONTACT and a custom destination', t => {
  const {home, env, setup} = sandbox(t);
  const dir = join(home, 'server settings');
  env.PUSH_CONTACT = 'https://example.org/contact?source=push#support';
  assert.equal(setup('--dir',dir).status, 0);
  const values = parseEnv(readFileSync(join(dir,'push.env'),'utf8'));
  assert.equal(values.PUSH_CONTACT, env.PUSH_CONTACT);
  assert.equal(values.TAPP_DB, join(dir, 'reminders.sqlite'));
});
