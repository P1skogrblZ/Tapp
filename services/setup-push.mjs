import {execFileSync} from 'node:child_process';
import {mkdirSync, realpathSync, writeFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {basename, dirname, isAbsolute, join, relative, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs, parseEnv} from 'node:util';
import webpush from 'web-push';

const usage = 'node setup-push.mjs --contact <mailto:… или https://…> [--dir <новый каталог>]';
const project = realpathSync.native(fileURLToPath(new URL('../', import.meta.url)));

class SetupError extends Error {}

function domain(host) {
  return host.length <= 253 && host.includes('.') && host.split('.').every(label =>
    /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label));
}

function validContact(value) {
  if (!value || value.length > 2048 || /[\s\\'"\x00-\x1f\x7f]/.test(value)) return false;
  if (value.startsWith('mailto:')) {
    const address = value.slice(7);
    const [user, host, ...rest] = address.split('@');
    return address.length <= 254 && user.length <= 64 && !!host && !rest.length &&
      /^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*$/i.test(user) && domain(host);
  }
  if (!/^https:\/\/[^/?#]/.test(value)) return false;
  try {
    const url = new URL(value);
    return !url.username && !url.password && domain(url.hostname);
  } catch { return false; }
}

function outsideProject(path) {
  const part = relative(project, path);
  if (!(part === '..' || part.startsWith('..' + sep) || isAbsolute(part))) {
    throw new SetupError('Укажите новый каталог за пределами проекта.');
  }
}

// Never change permissions of an existing directory. Protect the database and
// its future SQLite sidecar files as well as push.env.
function privateDirectory(path) {
  outsideProject(path);
  const parent = realpathSync.native(dirname(path));
  outsideProject(parent);
  const directory = join(parent, basename(path));
  if (process.platform === 'win32' && (!/^[a-z]:\\/i.test(directory) ||
      directory.slice(2).includes(':') || /[. ]$/.test(directory))) {
    throw new SetupError('Выберите новый каталог на локальном диске.');
  }
  mkdirSync(directory, {mode:0o700});
  const actual = realpathSync.native(directory);
  outsideProject(actual);
  if (process.platform === 'win32') {
    const system = join(process.env.SystemRoot, 'System32');
    const run = (exe, args) => execFileSync(join(system, exe), args,
      {encoding:'utf8', windowsHide:true, stdio:['ignore','pipe','pipe']});
    const sid = run('whoami.exe', ['/user','/fo','csv','/nh']).match(/"(S-1-[\d-]+)"\s*$/)?.[1];
    if (!sid) throw new SetupError('Не удалось определить владельца каталога.');
    run('icacls.exe', [actual, '/inheritance:r', '/grant:r', '*' + sid + ':(OI)(CI)F']);
  }
  return actual;
}

function setup() {
  let options;
  try {
    options = parseArgs({options:{contact:{type:'string'}, dir:{type:'string'}, help:{type:'boolean'}}}).values;
  } catch { throw new SetupError(usage); }
  if (options.help) return console.log(usage);
  const contact = options.contact ?? process.env.PUSH_CONTACT;
  if (!validContact(contact)) throw new SetupError('Нужен контакт владельца PUSH_CONTACT.\n' + usage);
  const path = resolve(options.dir ?? join(homedir(), '.tapp'));
  const directory = privateDirectory(path);
  const file = join(directory, 'push.env');
  const db = join(directory, 'reminders.sqlite');
  if (/['\x00-\x1f]/.test(db)) throw new SetupError('Выберите путь без апострофов и управляющих символов.');
  const keys = webpush.generateVAPIDKeys();
  const values = {PUSH_CONTACT:contact, PUSH_PUBLIC:keys.publicKey, PUSH_PRIVATE:keys.privateKey, TAPP_DB:db};
  const contents = Object.entries(values).map(([name,value]) => name + "='" + value + "'\n").join('');
  const parsed = parseEnv(contents);
  if (Object.keys(values).some(key => parsed[key] !== values[key])) {
    throw new SetupError('Не удалось сформировать push.env. Проверьте путь и контакт.');
  }
  writeFileSync(file, contents, {flag:'wx', mode:0o600});
  console.log('Настройки Web Push сохранены:', file);
}

try {
  setup();
} catch (error) {
  if (error instanceof SetupError) console.error(error.message);
  else if (error.code === 'EEXIST') console.error('Каталог уже существует. Выберите новый каталог или используйте сохранённый push.env.');
  else console.error('Настройка не завершена. Проверьте существование родительского каталога и права доступа.');
  process.exitCode = 1;
}
