/* Каждая сборка устанавливает свой набор файлов. Активируем только проверенную копию. */
const SHELL_CACHE = 'trainlog-shell-v166';
const BUILD = SHELL_CACHE.split('-v')[1];
const FONT_CACHE = 'trainlog-fonts-v1';
const CATALOG_CACHE = 'trainlog-exercise-catalog-v1';
const OPTIONAL = [
  // Один полный каталог для поиска и штрихкодов. Части по префиксу нужны только для сетевого резерва.
  'data/foods/index.json', 'data/foods/products.json.gz',
  'assets/avatars/k-orange-breath-v1.webp',
  'assets/avatars/k-orange-journal-v1.webp', 'assets/avatars/k-orange-victory-v1.webp',
  'assets/avatars/k-steel-journal-v1.webp', 'assets/avatars/k-steel-victory-v1.webp',
  'assets/avatars/k-crimson-journal-v1.webp', 'assets/avatars/k-crimson-victory-v1.webp',
  'assets/avatars/k-ember-journal-v1.webp', 'assets/avatars/k-ember-victory-v1.webp',
  'assets/avatars/k-iron-journal-v1.webp', 'assets/avatars/k-iron-victory-v1.webp',
  'assets/avatars/q-steel-journal-v1.webp', 'assets/avatars/q-steel-victory-v1.webp',
  'assets/avatars/q-crimson-journal-v1.webp', 'assets/avatars/q-crimson-victory-v1.webp',
  'assets/avatars/q-silver-journal-v1.webp', 'assets/avatars/q-silver-victory-v1.webp',
  'assets/avatars/q-blood-journal-v1.webp', 'assets/avatars/q-blood-victory-v1.webp',
  'assets/avatars/q-flame-journal-v1.webp', 'assets/avatars/q-flame-victory-v1.webp',
  'assets/companion-places.webp', 'assets/journey-horizon.jpg',
  'assets/atlas-knights/k-crimson_q-crimson.png',
  'assets/atlas-knights/k-ember_q-blood.png',
  'assets/atlas-knights/k-iron_q-flame.png',
  'assets/atlas-knights/k-orange_q-steel.png',
  'assets/atlas-knights/k-steel_q-silver.png',
  'assets/zxing-0.21.3.min.js',
  'assets/ocr-v1/tesseract.min.js','assets/ocr-v1/worker.min.js',
  'assets/ocr-v1/tesseract-core-lstm.wasm.js','assets/ocr-v1/rus.traineddata.gz','assets/ocr-v1/eng.traineddata.gz',
  'assets/rest/dark.webp', 'assets/rest/beige.webp', 'assets/rest/graphite.webp',
  'assets/rest/blue.webp', 'assets/rest/greyred.webp', 'assets/rest/stone.webp',
  'assets/nutrition-hearth.webp', 'assets/meals-v1.webp', 'assets/foods-v1.webp', 'assets/pantry-v1.webp', 'assets/market-v1.webp', 'assets/avatars/k-orange-thought-v1.png',
  'assets/avatars/k-steel-thought-v1.png',
  'assets/avatars/k-crimson-thought-v1.png',
  'assets/avatars/k-ember-thought-v1.png',
  'assets/avatars/k-iron-thought-v1.png',
  'assets/avatars/q-steel-thought-v1.png',
  'assets/avatars/q-crimson-thought-v1.png',
  'assets/avatars/q-silver-thought-v1.png',
  'assets/avatars/q-blood-thought-v1.png',
  'assets/avatars/q-flame-thought-v1.png',
  'assets/trainlog-icon-sheet.webp', 'assets/avatars/k-orange-perch-v1.png',
  'assets/avatars/k-crimson-perch-v1.png',
  'assets/avatars/k-crimson-standing-v1.png',
  'assets/avatars/k-ember-perch-v1.png',
  'assets/avatars/k-ember-standing-v1.png',
  'assets/avatars/k-iron-perch-v1.png',
  'assets/avatars/k-iron-standing-v1.png',
  'assets/avatars/k-orange-standing-v1.png',
  'assets/avatars/k-steel-perch-v1.png',
  'assets/avatars/k-steel-standing-v1.png',
  'assets/avatars/q-blood-perch-v1.png',
  'assets/avatars/q-blood-standing-v1.png',
  'assets/avatars/q-crimson-perch-v1.png',
  'assets/avatars/q-crimson-standing-v1.png',
  'assets/avatars/q-flame-perch-v1.png',
  'assets/avatars/q-flame-standing-v1.png',
  'assets/avatars/q-silver-perch-v1.png',
  'assets/avatars/q-silver-standing-v1.png',
  'assets/avatars/q-steel-perch-v1.png',
  'assets/avatars/q-steel-standing-v1.png',
  'assets/avatar.png', 'assets/front.webp', 'assets/back.webp', 'assets/front-lines.png', 'assets/back-lines.png', 'assets/avatars/k-orange.jpg', 'assets/avatars/k-steel.jpg', 'assets/avatars/k-crimson.jpg', 'assets/avatars/k-ember.jpg', 'assets/avatars/k-iron.jpg', 'assets/avatars/q-steel.jpg', 'assets/avatars/q-crimson.jpg', 'assets/avatars/q-silver.jpg', 'assets/avatars/q-blood.jpg', 'assets/avatars/q-flame.jpg', 'assets/exercise-icons.svg', 'assets/ex-generic.svg', 'assets/ex-own.png', 'assets/ex-bb_raise.jpg', 'assets/ex-behind-sheet.png', 'assets/ex-behind.jpg', 'assets/ex-bench_bb-sheet.png', 'assets/ex-bench_bb.jpg', 'assets/ex-bulg.jpg', 'assets/ex-cable_row.jpg', 'assets/ex-calf-sheet.png', 'assets/ex-calf.jpg', 'assets/ex-crunch-sheet.png', 'assets/ex-crunch.jpg', 'assets/ex-curl_b-sheet.png', 'assets/ex-curl_b.jpg', 'assets/ex-db_press.jpg', 'assets/ex-deadlift-sheet.png', 'assets/ex-deadlift.jpg', 'assets/ex-dips-sheet.png', 'assets/ex-dips.jpg', 'assets/ex-hangleg-sheet.png', 'assets/ex-hangleg.jpg', 'assets/ex-hipthrust.jpg', 'assets/ex-incline_db.jpg', 'assets/ex-lat_raise.jpg', 'assets/ex-legcurl-sheet.png', 'assets/ex-legcurl.jpg', 'assets/ex-legext.jpg', 'assets/ex-legpress-sheet.png', 'assets/ex-legpress.jpg', 'assets/ex-lunge-sheet.png', 'assets/ex-lunge.jpg', 'assets/ex-oh_tri.jpg', 'assets/ex-ohp_bb-sheet.png', 'assets/ex-ohp_bb.jpg', 'assets/ex-pulldown-sheet.png', 'assets/ex-pulldown.jpg', 'assets/ex-pullup-sheet.png', 'assets/ex-pullup.jpg', 'assets/ex-pushdown-sheet.png', 'assets/ex-pushdown.jpg', 'assets/ex-pushup.jpg', 'assets/ex-rdl.jpg', 'assets/ex-row_bb-sheet.png', 'assets/ex-row_bb.jpg', 'assets/ex-seated_row-sheet.png', 'assets/ex-seated_row.jpg', 'assets/ex-sh_db.jpg', 'assets/ex-squat_bb-sheet.png', 'assets/ex-squat_bb.jpg', 'assets/ex-stepup.jpg', 'assets/g-abs.jpg', 'assets/g-back.jpg', 'assets/g-biceps.jpg', 'assets/g-calves.jpg', 'assets/g-chest.jpg', 'assets/g-glutes.jpg', 'assets/g-ham.jpg', 'assets/g-quads.jpg', 'assets/g-shoulders.jpg', 'assets/g-triceps.jpg', 'assets/muscle-forearms-v1.png', 'assets/hero-home.jpg', 'assets/ic/arm.png', 'assets/ic/barcode.png', 'assets/ic/bolt.png', 'assets/ic/bookmark.png', 'assets/ic/broccoli.png', 'assets/ic/calendar.png', 'assets/ic/close.png', 'assets/ic/crown.png', 'assets/ic/doc.png', 'assets/ic/dumbbell.png', 'assets/ic/egg.png', 'assets/ic/flame.png', 'assets/ic/gift.png', 'assets/ic/help.png', 'assets/ic/info.png', 'assets/ic/knight.png', 'assets/ic/medal.png', 'assets/ic/photo.png', 'assets/ic/pyramid.png', 'assets/ic/refresh.png', 'assets/ic/repeat.png', 'assets/ic/rice.png', 'assets/ic/ring.png', 'assets/ic/salmon.png', 'assets/ic/scan.png', 'assets/ic/search.png', 'assets/ic/settings.png', 'assets/ic/star.png', 'assets/ic/stats.png', 'assets/ic/steak.png', 'assets/ic/stopwatch.png', 'assets/ic/torso.png', 'assets/ic/trophy.png', 'assets/ic/wheat.png', 'assets/avatars/k-crimson-dead.jpg', 'assets/avatars/k-crimson-hurt.jpg', 'assets/avatars/k-crimson-norm.jpg', 'assets/avatars/k-crimson-ok.jpg', 'assets/avatars/k-crimson-tired.jpg', 'assets/avatars/k-ember-dead.jpg', 'assets/avatars/k-ember-hurt.jpg', 'assets/avatars/k-ember-norm.jpg', 'assets/avatars/k-ember-ok.jpg', 'assets/avatars/k-ember-tired.jpg', 'assets/avatars/k-iron-dead.jpg', 'assets/avatars/k-iron-hurt.jpg', 'assets/avatars/k-iron-norm.jpg', 'assets/avatars/k-iron-ok.jpg', 'assets/avatars/k-iron-tired.jpg', 'assets/avatars/k-orange-dead.jpg', 'assets/avatars/k-orange-hurt.jpg', 'assets/avatars/k-orange-norm.jpg', 'assets/avatars/k-orange-ok.jpg', 'assets/avatars/k-orange-tired.jpg', 'assets/avatars/k-steel-dead.jpg', 'assets/avatars/k-steel-hurt.jpg', 'assets/avatars/k-steel-norm.jpg', 'assets/avatars/k-steel-ok.jpg', 'assets/avatars/k-steel-tired.jpg', 'assets/avatars/q-blood-dead.jpg', 'assets/avatars/q-blood-hurt.jpg', 'assets/avatars/q-blood-norm.jpg', 'assets/avatars/q-blood-ok.jpg', 'assets/avatars/q-blood-tired.jpg', 'assets/avatars/q-crimson-dead.jpg', 'assets/avatars/q-crimson-hurt.jpg', 'assets/avatars/q-crimson-norm.jpg', 'assets/avatars/q-crimson-ok.jpg', 'assets/avatars/q-crimson-tired.jpg', 'assets/avatars/q-flame-dead.jpg', 'assets/avatars/q-flame-hurt.jpg', 'assets/avatars/q-flame-norm.jpg', 'assets/avatars/q-flame-ok.jpg', 'assets/avatars/q-flame-tired.jpg', 'assets/avatars/q-silver-dead.jpg', 'assets/avatars/q-silver-hurt.jpg', 'assets/avatars/q-silver-norm.jpg', 'assets/avatars/q-silver-ok.jpg', 'assets/avatars/q-silver-tired.jpg', 'assets/avatars/q-steel-dead.jpg', 'assets/avatars/q-steel-hurt.jpg', 'assets/avatars/q-steel-norm.jpg', 'assets/avatars/q-steel-ok.jpg', 'assets/avatars/q-steel-tired.jpg'
];
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

// Public script URLs are stable. Pin the bytes of this release for installs
// and repairs, including when the origin is part-way through another deploy.
// Hash UTF-8 after CRLF -> LF, as Git can check these files out either way.
const MODULES = {
  'drive-sync.js': 'e3302377bbce9a220caa0fa6be7cf77544032a4bc89cf2a5d091cafe25d40fa5',
  'data/exercise-names-ru.js': '8330cfbdb75760bc0a787fb8216f7c56ebae40ed412ca4a2c5df4fab2cd2047e',
  'data/spirit.js': 'd0817afc4850b94d4c941345d34c7f2b97fc132197ac9fff7ef3815a7b8be39d',
  'data/calendar.js': 'b6ee4c9c022ae2c0f4788a0f5b23381119dec33757b603ea63d1b8166edc7ed5',
  'data/workout-calendar.js': 'caba6357b3ac3f56ef11acc375dac948e930ea581aa254c8e04cf7cdf6c6d3e6',
  'data/label-badges.js': '5739348399c05694f9072ac02782561788727d53e5e5bba7b82f406f5dce7cd6'
};
const CORE = ['index.html', ...Object.keys(MODULES), 'manifest.webmanifest','favicon.svg',
  'icons/icon-192.png','icons/icon-512.png','icons/icon-maskable-512.png','icons/apple-touch-icon.png'];
// Packages are independent of the app build. Change the corresponding cache
// revision and legacy compatibility when replacing files at the same URLs.
const packages = {
  catalog: {name:'trainlog-foods-v1', paths:[]},
  ocr: {name:'trainlog-ocr-v1', paths:[]},
  art: {name:'trainlog-art-v1', paths:[]}
};
const root = new URL('./', self.location.href);
const required = new Map();
for (const path of OPTIONAL) {
  const pkg = path.startsWith('data/foods/') ? packages.catalog :
    /^assets\/(ocr-|zxing-)/.test(path) ? packages.ocr : packages.art;
  pkg.paths.push(path);
  required.set(new URL(path, root).pathname, {path, name:pkg.name});
}
for (const path of CORE) required.set(new URL(path, root).pathname, {path, name:SHELL_CACHE});

async function usable(path, res) {
  if (!res || res.status !== 200 || res.redirected || res.headers.get('content-length') === '0') return false;
  const mime = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (path === 'index.html') {
    if (mime !== 'text/html') return false;
    const page = await res.clone().text();
    return page.slice(0,2048).includes('<meta name="tapp-build" content="' + BUILD + '">') &&
      page.trimEnd().endsWith('</html>') && Object.keys(MODULES).every(file => page.includes('src="'+file+'"'));
  }
  if (/\.js$/.test(path)) {
    if (!/^(text|application)\/(java|ecma)script$/.test(mime)) return false;
    if (!MODULES[path]) return true;
    const code = (await res.clone().text()).replace(/\r\n/g,'\n');
    const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(code));
    return Array.from(new Uint8Array(digest), b=>b.toString(16).padStart(2,'0')).join('') === MODULES[path];
  }
  if (/\.(webp|png|jpg|svg)$/.test(path)) return mime.startsWith('image/');
  return !!mime && mime !== 'text/html' && mime !== 'application/xhtml+xml' && mime !== 'text/plain';
}

async function download(path) {
  const response = await fetch(new URL(path, root).href, {cache:'reload', signal:AbortSignal.timeout?.(60000)});
  if (!await usable(path,response)) throw new Error('Invalid offline file: '+path);
  return response;
}

async function previousShells() {
  return (await caches.keys()).filter(name => /^trainlog-shell-v\d+$/.test(name) && +name.split('-v')[1] < +BUILD);
}

// v162-165 shipped the very same optional files in a monolithic cache.
// Keep serving them directly if a quota limit prevents making a second copy.
let legacy;
async function savedPackage(path) {
  if (!legacy) legacy = previousShells().then(names => Promise.all(names.reverse()
    .filter(name => /^trainlog-shell-v16[2-5]$/.test(name)).map(name => caches.open(name))));
  for (const old of await legacy) {
    const saved = await old.match(path);
    if (await usable(path,saved)) return saved;
  }
}

// Share a request between the background downloader and a foreground lookup.
// Failure to write an optional cache must not break online use.
const pending = new Map();
async function load(path, cache, optional) {
  if (!pending.has(path)) pending.set(path,(async () => {
    const response = (optional && await savedPackage(path)) || await download(path);
    await cache.put(path,response.clone()).catch(()=>{});
    return response;
  })().finally(()=>pending.delete(path)));
  return (await pending.get(path)).clone();
}

async function inspect(name, paths, repair) {
  const cache = await caches.open(name);
  let missing = 0;
  // Bound parallel reads and network traffic. A broken image cannot cancel OCR.
  let index = 0;
  async function next() {
    while (index < paths.length) {
      const path = paths[index++];
      try {
        if (await usable(path,await cache.match(path))) continue;
        if (repair) {
          await load(path,cache,name !== SHELL_CACHE);
          if (await usable(path,await cache.match(path))) continue;
        }
      } catch { /* Leave unavailable files in the report. */ }
      missing++;
    }
  }
  await Promise.all(Array.from({length:repair ? 3 : 8},next));
  return {total:paths.length,missing,ready:missing === 0};
}

let background, progressTimer;
async function inspectPackages(repair) {
  const results = await Promise.all(Object.entries(packages).map(async ([id,pkg]) => {
    if (repair) pkg.loading = true;
    let status;
    try {
      status = await inspect(pkg.name,pkg.paths,repair);
    } catch {
      // An unavailable optional cache cannot invalidate the installed journal.
      status = {total:pkg.paths.length,missing:pkg.paths.length,ready:false};
    } finally {
      if (repair) {
        pkg.loading = false;
        // Report finished packages even when another download is stalled.
        if (!progressTimer) progressTimer = setTimeout(() => {
          progressTimer = null;
          if (background) notify().catch(()=>{});
        },1000);
      }
    }
    return [id,{...status,loading:!!pkg.loading}];
  }));
  return Object.fromEntries(results);
}
async function report(repair) {
  const core = await inspect(SHELL_CACHE,CORE,repair);
  if (core.ready && !requested && self.navigator?.onLine !== false) prefetch();
  const filling = background;
  let packs = await inspectPackages(false);
  if (filling && !background) packs = await inspectPackages(false);
  return {build:BUILD,...core,packages:packs,loading:!!background};
}
async function notify() {
  for (const client of await self.clients.matchAll({type:'window'})) {
    client.postMessage('tapp:packages-changed');
  }
}
// Older documents send health probes but do not know the prefetch message.
// A service worker may have restarted between activation and the first probe.
let requested = false;
function prefetch() {
  requested = true;
  if (!background) background = (async () => {
    const packs = await inspectPackages(true);
    // Never discard a previous copy if quota, disconnection or eviction
    // left a hole. Repeated repair resumes at the first missing file.
    if (Object.values(packs).every(pack=>pack.ready)) {
      legacy = Promise.resolve([]);
      await Promise.all((await previousShells()).map(name=>caches.delete(name)));
    }
  })().catch(()=>{}).finally(()=>{
    clearTimeout(progressTimer);
    progressTimer = null;
    background = null;
    return notify().catch(()=>{});
  });
  return background;
}

self.addEventListener('message', function (e) {
  if (e.data === 'tapp:prefetch') {
    e.waitUntil(prefetch());
    return;
  }
  const old = e.data === 'tapp:offline';
  if (!e.ports[0] || (!old && e.data !== 'tapp:health' && e.data !== 'tapp:repair')) return;
  e.waitUntil(report(e.data === 'tapp:repair')
    .then(result => {
      e.ports[0].postMessage(old ? result.ready : result);
      return background;
    })
    .catch(() => e.ports[0].postMessage(false)));
});

self.addEventListener('install', function (e) {
  e.waitUntil((async () => {
    // Consume each response immediately. Deferring large bodies until all
    // headers arrive can exhaust the origin's HTTP/1.1 connections.
    const existed = (await caches.keys()).includes(SHELL_CACHE);
    const cache = await caches.open(SHELL_CACHE);
    const writes = await Promise.allSettled(CORE.map(async path => cache.put(path,await download(path))));
    if (writes.some(w=>w.status==='rejected') || !(await inspect(SHELL_CACHE,CORE,false)).ready) {
      if (!existed) await caches.delete(SHELL_CACHE);
      throw new Error('Incomplete Tapp installation');
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', function (e) {
  // A slow or unreachable optional file must never hold up activation.
  e.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);

  if (url.origin === self.location.origin) {
    const entry = required.get(url.pathname === root.pathname ? root.pathname+'index.html' : url.pathname);
    if (!entry || (req.mode === 'navigate' && entry.path !== 'index.html')) return;
    const {path,name} = entry;
    e.respondWith((async () => {
      let cache;
      try {
        cache = await caches.open(name);
        const hit = await cache.match(path);
        if (await usable(path,hit)) return hit;
      } catch {
        if (name !== SHELL_CACHE) return (await savedPackage(path)) || download(path);
        return download(path);
      }
      return load(path,cache,name !== SHELL_CACHE);
    })());
    return;
  }

  if (FONT_HOSTS.indexOf(url.hostname) >= 0) {
    e.respondWith(
      caches.open(FONT_CACHE).then(function (cache) {
        return cache.match(req).then(function (hit) {
          var net = fetch(req).then(function (res) {
            if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
            return res;
          }).catch(function () { return hit; });
          return hit || net;
        });
      })
    );
  }
});

// Generic reminders never contain diary data.
self.addEventListener('push',function(e) {
  const text=e.data ? e.data.text() : '';
  const test=/^test:[a-f0-9-]{36}$/.test(text);
  e.waitUntil((async function(){
    await self.registration.showNotification('Tapp · Боевой дух',{
      body:test?'Проверка уведомлений. Расписание осталось прежним.':'Если есть что записать, дневник под рукой.',
      icon:'icons/icon-192.png',tag:test?'tapp-test':'tapp-diary',silent:true
    });
    if(test) {
      const tabs=await self.clients.matchAll({type:'window',includeUncontrolled:true});
      for(const tab of tabs) if(tab.url.startsWith(self.registration.scope))
        tab.postMessage({type:'tapp-push-test',id:text.slice(5)});
    }
  })());
});
self.addEventListener('notificationclick',function(e) {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({type:'window'}).then(function(windows) {
    var client=windows.find(function(w){return w.url.startsWith(self.registration.scope);});
    return client?client.focus():self.clients.openWindow(self.registration.scope);
  }));
});
