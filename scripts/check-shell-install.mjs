import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {extname} from 'node:path';
import {runInNewContext} from 'node:vm';

const root = new URL('../', import.meta.url);
const script = readFileSync(new URL('sw.js', root), 'utf8');
const page = readFileSync(new URL('index.html', root), 'utf8');
const location = new URL('https://example.test/tapp/sw.js');
const absolute = req => new URL(req.url || req, location).href;
const failedPage = () => new Response('<!doctype html><title>Login</title>', {headers:{'Content-Type':'text/html; charset=utf-8'}});
const types = {
  '.html':'text/html', '.js':'application/javascript', '.json':'application/json',
  '.webmanifest':'application/manifest+json', '.png':'image/png', '.jpg':'image/jpeg',
  '.svg':'image/svg+xml', '.webp':'image/webp', '.gz':'application/octet-stream'
};

// Exercise the real service worker against an isolated origin. Cache.addAll
// accepts a 200 HTML response even for a script, but a failed batch is atomic.
function worker() {
  const handlers = {}, stores = new Map(), overrides = new Map();
  let skipped = false;
  async function fetch(req) {
    const path = new URL(absolute(req)).pathname.slice('/tapp/'.length) || 'index.html';
    if (overrides.has(path)) return overrides.get(path)();
    const data = readFileSync(new URL(path, root));
    const response = new Response(data, {headers:{'Content-Type':types[extname(path)], 'Content-Length':String(data.length)}});
    Object.defineProperty(response,'url',{value:absolute(req)});
    return response;
  }
  class Store extends Map {
    async addAll(paths) {
      const pairs = await Promise.all(paths.map(async path => {
        const response = await fetch(path);
        if (!response.ok) throw new TypeError('bad status');
        return [absolute(path),response];
      }));
      for (const [url, response] of pairs) this.set(url, response);
    }
    async put(req, response) { this.set(absolute(req), response); }
    async match(req) {
      const copy = this.get(absolute(req))?.clone();
      if (copy) Object.defineProperty(copy,'url',{value:absolute(req)});
      return copy;
    }
    async matchAll(req) {
      if (req) return [await this.match(req)].filter(Boolean);
      return Promise.all(Array.from(super.keys(), url=>this.match(url)));
    }
    async keys() { return Array.from(super.keys(), url => new Request(url)); }
    async delete(req) { return super.delete(absolute(req)); }
  }
  const caches = {
    async open(name) {
      if (!stores.has(name)) stores.set(name,new Store());
      return stores.get(name);
    },
    async keys() { return [...stores.keys()]; },
    async delete(name) { return stores.delete(name); },
    async match(req) {
      for (const store of stores.values()) {
        const hit = await store.match(req);
        if (hit) return hit;
      }
    }
  };
  const self = {
    location, registration:{scope:absolute('./')}, clients:{async claim(){}},
    addEventListener(type, cb){ handlers[type] = cb; },
    async skipWaiting(){ skipped = true; }
  };
  const ctx = {URL, Response, Headers, Request, TextDecoder, self, location, caches, fetch, console,
    setTimeout:(f,n)=>setTimeout(f,n).unref(), clearTimeout};
  const name = runInNewContext(script + '\nSHELL_CACHE', ctx);
  async function emit(type, payload = {}) {
    const tasks = [];
    handlers[type]({...payload, waitUntil:p=>tasks.push(p)});
    await Promise.all(tasks);
  }
  return {
    overrides, caches, name, emit, skipped:()=>skipped,
    async ready(data='tapp:offline') {
      const answers = [];
      await emit('message', {data, ports:[{postMessage:v=>answers.push(v)}]});
      assert.equal(answers.length,1);
      return answers[0];
    },
    async navigate() {
      let result;
      await emit('fetch', {request:{url:absolute('./'),mode:'navigate',method:'GET'}, respondWith:p=>{result=p;}});
      return result;
    }
  };
}

test('complete install reports ready until a required script disappears', async () => {
  const w = worker();
  await w.emit('install');
  assert.equal(w.skipped(),true);
  await w.emit('activate');
  assert.equal(await w.ready(),true);
  const cache = await w.caches.open(w.name);
  const original = await cache.match('data/spirit.js');
  await cache.put('data/spirit.js', failedPage());
  assert.equal(await w.ready(),false,'URL still exists but now points to HTML');
  await cache.put('data/spirit.js', original);
  assert.equal(await w.ready(),true);
  assert.ok(await cache.delete('data/spirit.js'));
  assert.equal(await w.ready(),false);
  const report=await w.ready('tapp:health');
  assert.equal(report.missing,1);
  assert.equal('trainlog-shell-v'+report.build,w.name);
  w.overrides.set('data/spirit.js',failedPage);
  assert.equal((await w.ready('tapp:repair')).ready,false);
  assert.equal(await cache.match('data/spirit.js'),undefined);
  w.overrides.clear();
  assert.equal((await w.ready('tapp:repair')).missing,0);
  assert.equal(await w.ready(),true);
});

for (const [label, path, fail] of [
  ['different HTML build','index.html',()=>new Response(page
    .replace(/<meta[^>]*name=["']tapp-build["'][^>]*>/gi,'')
    .replace('<head>','<head><meta name="tapp-build" content="100">'),{headers:{'Content-Type':'text/html'}})],
  ['HTML in place of script','data/spirit.js',failedPage],
  ['HTML in place of atlas image','assets/front.webp',failedPage],
  ['network interruption','data/calendar.js',()=>{throw new TypeError('network disconnected');}],
  ['HTTP 503','data/calendar.js',()=>new Response(null,{status:503})]
]) {
  test(label + ' must not replace the previous offline shell', async () => {
    const w=worker();
    const old = await w.caches.open('trainlog-shell-v1');
    await old.put('index.html', new Response('working copy'));
    w.overrides.set(path, fail);
    await assert.rejects(w.emit('install'));
    assert.equal(w.skipped(),false);
    assert.equal(await w.ready(),false);
    assert.equal(await (await w.caches.match('index.html')).text(),'working copy');
  });
}

test('navigation to a login page does not overwrite the offline diary', async () => {
  const w = worker();
  await w.emit('install');
  await w.emit('activate');
  w.overrides.set('index.html',failedPage);
  await w.navigate();
  w.overrides.set('index.html',()=>{throw new TypeError('offline');});
  const response = await w.navigate();
  assert.ok((await response.text()).includes('data/spirit.js'), 'lost the last working HTML');
});

test('failed update is visible even if the previous controller replies ready', async () => {
  const start = page.indexOf('  function showOfflineState(');
  const end = page.indexOf('  function reminderSettings(',start);
  assert.ok(start>=0 && end>start);
  const line = {}, controller = {postMessage:(msg,ports)=>ports[0].postMessage(true)};
  class Channel {
    port1 = {close(){}};
    port2 = {postMessage:data=>this.port1.onmessage({data})};
  }
  const ctx = {document:{getElementById:id=>id==='offline-state'?line:null}, MessageChannel:Channel,
    navigator:{serviceWorker:{controller}}, offlinePhase:'failed',offlineProbe:0,setTimeout,clearTimeout};
  runInNewContext(page.slice(start,end),ctx);
  ctx.showOfflineState();
  assert.match(line.textContent,/не удалось|ошиб|предыдущ|не заверш|не обнов/i);
});
