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

// Exercise installation, repair and cached requests against an isolated origin.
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
    location, registration:{scope:absolute('./')}, clients:{async claim(){},async matchAll(){return [];}},
    addEventListener(type, cb){ handlers[type] = cb; },
    async skipWaiting(){ skipped = true; }
  };
  const ctx = {URL, Response, Headers, Request, TextDecoder, TextEncoder, crypto, AbortSignal, self, location, caches, fetch, console,
    setTimeout:(f,n)=>setTimeout(f,n).unref(), clearTimeout};
  const [name, files] = runInNewContext(script + '\n[SHELL_CACHE, CORE.concat(OPTIONAL)]', ctx);
  async function emit(type, payload = {}) {
    const tasks = [];
    handlers[type]({...payload, waitUntil:p=>tasks.push(p)});
    await Promise.all(tasks);
  }
  return {
    overrides, caches, name, files, emit, skipped:()=>skipped,
    async ready(data='tapp:offline') {
      const answers = [];
      await emit('message', {data, ports:[{postMessage:v=>answers.push(v)}]});
      assert.equal(answers.length,1);
      return answers[0];
    },
    async asset(path) {
      let result;
      await emit('fetch',{request:{url:absolute(path),method:'GET'},respondWith:p=>{result=p;}});
      return result;
    },
    async navigate() {
      let result;
      await emit('fetch', {request:{url:absolute('./'),mode:'navigate',method:'GET'}, respondWith:p=>{result=p;}});
      return result;
    }
  };
}

test('every shell and optional package resource is unique and available in the checkout', () => {
  const {files}=worker();
  assert.equal(new Set(files).size,files.length);
  for (const file of files) assert.ok(readFileSync(new URL(file,root)).length,file);
});

test('offline install keeps the launch manifest and matching phone and tablet icons', async () => {
  const w=worker();
  await w.emit('install');
  await w.emit('activate');
  const cache=await w.caches.open(w.name);
  const manifest=await (await cache.match('manifest.webmanifest')).json();
  assert.equal(manifest.display,'standalone');
  assert.equal(absolute(manifest.start_url),absolute('./'));
  assert.equal(absolute(manifest.scope),absolute('./'));
  assert.equal(manifest.orientation,'any');
  const pngSize=async path=>{
    const file=await cache.match(path);
    assert.ok(file,path);
    const data=Buffer.from(await file.arrayBuffer());
    assert.equal(data.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
    return data.readUInt32BE(16)+'x'+data.readUInt32BE(20);
  };
  for (const purpose of ['any','maskable']) {
    for (const sizes of ['192x192','512x512']) {
      const icon=manifest.icons.find(x=>x.purpose===purpose && x.sizes===sizes);
      assert.ok(icon,purpose+' '+sizes);
      assert.equal(await pngSize(icon.src),sizes);
    }
  }
  const apple=page.match(/rel="apple-touch-icon" href="([^"]+)"/);
  assert.ok(apple);
  assert.equal(await pngSize(apple[1]),'180x180');
});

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
  ['wrong script version','data/calendar.js',()=>new Response('/* other build */',{headers:{'Content-Type':'text/javascript'}})],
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

function offlinePanel(reply, phase='check') {
  const start = page.indexOf('  function showOfflineState(');
  const end = page.indexOf('  function registerOffline(',start);
  assert.ok(start>=0 && end>start);
  const line={}, button={dataset:{},isConnected:true}, open={}, requests=[];
  const packs={}, download={};
  const controls={'offline-state':line,'device-check':button,'device-open':open,'offline-packs':packs,'offline-download':download};
  const controller = {postMessage(msg,ports) {
    requests.push(msg);
    ports[0].postMessage(reply);
  }};
  class Channel {
    port1 = {close(){}};
    port2 = {postMessage:data=>this.port1.onmessage({data})};
  }
  let updates=0;
  const ctx = {document:{getElementById:id=>controls[id]}, MessageChannel:Channel,
    navigator:{serviceWorker:{controller},onLine:true}, offlinePhase:phase,offlineProbe:0,setTimeout,clearTimeout,
    tappBuild:'10',deviceReg:{async update(){updates++;}},window:{TappCalendar:{},TappWorkoutCalendar:{},spiritIntent(){}}};
  runInNewContext(page.slice(start,end),ctx);
  ctx.showOfflineState();
  return {ctx,line,button,open,packs,download,requests,updates:()=>updates};
}

test('failed update is visible even if the previous controller replies ready', () => {
  const {line}=offlinePanel({build:'9',ready:true},'failed');
  assert.match(line.textContent,/не удалось|ошиб|предыдущ|не заверш|не обнов/i);
});

test('if the new controller is incomplete, repair it before offering to open it', () => {
  const reply={build:'11',ready:false,total:255,missing:1};
  const {ctx,line,button,open,updates}=offlinePanel(reply);
  assert.match(line.textContent,/Сборка 11/);
  assert.equal(button.dataset.repair,'yes');
  assert.equal(open.hidden,true);
  reply.ready=true;
  reply.missing=0;
  ctx.checkDevice(button);
  assert.equal(updates(),0);
  assert.equal(open.hidden,false);
  assert.equal(button.hidden,true);
});

test('after a failed repair, check once for a replacement shell only if online', async () => {
  for(const online of [true,false]){
    const {ctx,button,requests,updates}=offlinePanel({build:'10',ready:false,total:255,missing:1});
    ctx.navigator.onLine=online;
    ctx.checkDevice(button);
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(updates(),Number(online));
    assert.deepEqual(requests,online ? ['tapp:health','tapp:repair','tapp:health'] : ['tapp:health','tapp:repair']);
    assert.equal(button.dataset.repair,'yes');
    assert.equal(button.disabled,false);
  }

});

test('cold launch never waits for a slow origin; optional failures stay isolated and retry', async () => {
  const w=worker();
  let requests=0, release;
  const slow=new Promise(resolve=>{ release=()=>resolve(failedPage()); });
  w.overrides.set('assets/front.webp',()=>{requests++;return slow;});
  await w.emit('install');
  await w.emit('activate');
  assert.equal(requests,0,'art held up activation');
  w.overrides.set('index.html',()=>{requests++;return slow;});
  const fetching=w.emit('message',{data:'tapp:prefetch'});
  const response=await w.navigate();
  assert.ok((await response.text()).includes('data/spirit.js'));
  release();
  await fetching;
  assert.equal(requests,1,'unexpected network navigation');
  const first=await w.ready('tapp:health');
  assert.ok(first.ready && first.packages.ocr.ready && first.packages.catalog.ready);
  assert.equal(first.packages.art.missing,1);
  assert.equal(first.total,13);
  w.overrides.clear();
  w.overrides.set('assets/ocr-v1/worker.min.js',()=>{requests++;return failedPage();});
  await w.emit('message',{data:'tapp:prefetch'});
  assert.ok((await w.ready('tapp:health')).packages.art.ready);
  assert.equal(requests,1,'downloaded an already cached OCR file');
});

test('legacy downloads survive an interrupted migration and remain available offline', async () => {
  const w=worker();
  const old=await w.caches.open('trainlog-shell-v165');
  const path='assets/ocr-v1/worker.min.js';
  await old.put(path,new Response('legacy worker',{headers:{'Content-Type':'text/javascript'}}));
  w.overrides.set(path,()=>{throw new TypeError('offline');});
  w.overrides.set('assets/front.webp',failedPage);
  await w.emit('install');
  await w.emit('activate');
  assert.equal(await (await w.asset(path)).text(),'legacy worker');
  await w.emit('message',{data:'tapp:prefetch'});
  assert.ok((await w.caches.keys()).includes('trainlog-shell-v165'));
  w.overrides.delete('assets/front.webp');
  await w.emit('message',{data:'tapp:prefetch'});
  assert.ok(!(await w.caches.keys()).includes('trainlog-shell-v165'));
  assert.equal(await (await w.asset(path)).text(),'legacy worker');
});

test('one failure in each package leaves the journal usable and retries only missing files', async () => {
  const w=worker(), missing=['assets/front.webp','assets/ocr-v1/worker.min.js','data/foods/products.json.gz'];
  for (const path of missing) w.overrides.set(path,failedPage);
  await w.emit('install');
  await w.emit('activate');
  await w.emit('message',{data:'tapp:prefetch'});
  const report=await w.ready('tapp:health');
  assert.ok(report.ready && !report.loading);
  for (const pack of Object.values(report.packages)) assert.equal(pack.missing,1);
  const panel=offlinePanel({...report,build:'10'});
  assert.match(panel.line.textContent,/Журнал/);
  assert.match(panel.packs.textContent,/Продукты — 1 из 2/);
  assert.match(panel.packs.textContent,/Сканер этикеток — 5 из 6/);
  assert.match(panel.packs.textContent,/Иллюстрации — 232 из 233/);
  assert.equal(panel.download.hidden,false);
  panel.ctx.navigator.onLine=false;
  panel.ctx.showOfflineState();
  assert.equal(panel.download.disabled,true);
  w.overrides.clear();
  let repeated=0;
  for (const path of ['assets/back.webp','assets/ocr-v1/tesseract.min.js','data/foods/index.json'])
    w.overrides.set(path,()=>{repeated++;return failedPage();});
  await w.emit('message',{data:'tapp:prefetch'});
  const repaired=await w.ready('tapp:health');
  assert.equal(repeated,0);
  assert.ok(Object.values(repaired.packages).every(p=>p.ready));
  assert.equal(offlinePanel({...repaired,build:'10'}).download.hidden,true);
});

test('a storage error in the art cache cannot disable the core or the scanner', async () => {
  const w=worker();
  await w.emit('install');
  const open=w.caches.open;
  w.caches.open=async name=>{
    if(name==='trainlog-art-v1')throw new Error('storage unavailable');
    return open(name);
  };
  await w.emit('message',{data:'tapp:prefetch'});
  const report=await w.ready('tapp:health');
  assert.ok(report.ready && report.packages.ocr.ready && report.packages.catalog.ready);
  assert.equal(report.packages.art.ready,false);
  assert.equal((await w.asset('assets/front.webp')).status,200);
});
