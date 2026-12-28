import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const sub = { endpoint: 'fixture' }, worker = new EventTarget();
let receive, captured, message, pending, expired = false;
function receipt(data) {
  worker.dispatchEvent(Object.assign(new Event('message'), { data }));
}
const scope = 'https://example.test/Tapp/';
const self = {
  addEventListener(name, handler) { assert.equal(name, 'push'); receive = handler; },
  registration: { scope, async showNotification(title, options) { captured = options; } },
  clients: { matchAll: async () => [
    { url: scope, postMessage: receipt },
    { url: 'https://example.test/other/', postMessage: () => assert.fail('Out of scope') }
  ] }
};
runInNewContext(sw.slice(sw.indexOf("self.addEventListener('push'"), sw.indexOf("self.addEventListener('notificationclick'")), { self });
async function deliver(text) {
  receive({ data: { text: () => text }, waitUntil(task) { pending = task; } });
  await pending;
}
const env = {
  Notification: { permission: 'granted' }, navigator: { serviceWorker: worker }, crypto,
  setTimeout: fn => setTimeout(fn, 5), clearTimeout,
  async spiritRequest(route, body) {
    assert.equal(route, 'reminder');
    assert.deepEqual(Object.keys(body).sort(), ['action','id','sub']);
    assert.equal(body.action, 'test');
    message = body.id;
    await deliver('test:' + message);
    return { test: 'sent' };
  }
};
runInNewContext(html.slice(html.indexOf('  async function testReminder('), html.indexOf('  async function changeReminder(')), env);
assert.match(await env.testReminder(sub, {}), /уведомление получено/);
assert.equal(captured.tag, 'tapp-test');
assert.equal(captured.silent, true);
await deliver('diary');
assert.equal(captured.tag, 'tapp-diary');
env.spiritRequest = async () => {
  receipt({ type: 'tapp-push-test', id: message });
  return { test: 'sent' };
};
assert.match(await env.testReminder(sub, {}), /не подтвердило/);
env.spiritRequest = async () => ({ test: 'expired' });
assert.match(await env.testReminder({ async unsubscribe() { expired = true; } }, {}), /истёк/);
assert.equal(expired, true);
env.Notification.permission = 'denied';
assert.match(await env.testReminder(sub, {}), /Разреши/);
console.log('PASS push receipt, unrelated responses, timeout, scope, expired subscription and permission');
