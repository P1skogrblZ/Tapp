/* Каждая сборка устанавливает свой набор файлов. Активируем только проверенную копию. */
const SHELL_CACHE = 'trainlog-shell-v158';
const BUILD = SHELL_CACHE.split('-v')[1];
const FONT_CACHE = 'trainlog-fonts-v1';
const CATALOG_CACHE = 'trainlog-exercise-catalog-v1';
const SHELL = [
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
  'assets/nutrition-hearth.webp', 'assets/meal-quick.webp', 'assets/avatars/k-orange-thought-v1.png',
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
  './', 'index.html', 'drive-sync.js', 'data/exercise-names-ru.js', 'data/spirit.js', 'data/calendar.js', 'data/workout-calendar.js', 'data/label-badges.js', 'manifest.webmanifest', 'favicon.svg',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png',
  'assets/avatar.png', 'assets/front.webp', 'assets/back.webp', 'assets/front-lines.png', 'assets/back-lines.png', 'assets/avatars/k-orange.jpg', 'assets/avatars/k-steel.jpg', 'assets/avatars/k-crimson.jpg', 'assets/avatars/k-ember.jpg', 'assets/avatars/k-iron.jpg', 'assets/avatars/q-steel.jpg', 'assets/avatars/q-crimson.jpg', 'assets/avatars/q-silver.jpg', 'assets/avatars/q-blood.jpg', 'assets/avatars/q-flame.jpg', 'assets/exercise-icons.svg', 'assets/ex-generic.svg', 'assets/ex-own.png', 'assets/ex-bb_raise.jpg', 'assets/ex-behind-sheet.png', 'assets/ex-behind.jpg', 'assets/ex-bench_bb-sheet.png', 'assets/ex-bench_bb.jpg', 'assets/ex-bulg.jpg', 'assets/ex-cable_row.jpg', 'assets/ex-calf-sheet.png', 'assets/ex-calf.jpg', 'assets/ex-crunch-sheet.png', 'assets/ex-crunch.jpg', 'assets/ex-curl_b-sheet.png', 'assets/ex-curl_b.jpg', 'assets/ex-db_press.jpg', 'assets/ex-deadlift-sheet.png', 'assets/ex-deadlift.jpg', 'assets/ex-dips-sheet.png', 'assets/ex-dips.jpg', 'assets/ex-hangleg-sheet.png', 'assets/ex-hangleg.jpg', 'assets/ex-hipthrust.jpg', 'assets/ex-incline_db.jpg', 'assets/ex-lat_raise.jpg', 'assets/ex-legcurl-sheet.png', 'assets/ex-legcurl.jpg', 'assets/ex-legext.jpg', 'assets/ex-legpress-sheet.png', 'assets/ex-legpress.jpg', 'assets/ex-lunge-sheet.png', 'assets/ex-lunge.jpg', 'assets/ex-oh_tri.jpg', 'assets/ex-ohp_bb-sheet.png', 'assets/ex-ohp_bb.jpg', 'assets/ex-pulldown-sheet.png', 'assets/ex-pulldown.jpg', 'assets/ex-pullup-sheet.png', 'assets/ex-pullup.jpg', 'assets/ex-pushdown-sheet.png', 'assets/ex-pushdown.jpg', 'assets/ex-pushup.jpg', 'assets/ex-rdl.jpg', 'assets/ex-row_bb-sheet.png', 'assets/ex-row_bb.jpg', 'assets/ex-seated_row-sheet.png', 'assets/ex-seated_row.jpg', 'assets/ex-sh_db.jpg', 'assets/ex-squat_bb-sheet.png', 'assets/ex-squat_bb.jpg', 'assets/ex-stepup.jpg', 'assets/fd-apple-sheet.png', 'assets/fd-apple.jpg', 'assets/fd-avocado-sheet.png', 'assets/fd-banana-sheet.png', 'assets/fd-banana.jpg', 'assets/fd-bar-sheet.png', 'assets/fd-bar.jpg', 'assets/fd-berries-sheet.png', 'assets/fd-broc-sheet.png', 'assets/fd-broc.jpg', 'assets/fd-chicken-sheet.png', 'assets/fd-chicken.jpg', 'assets/fd-eggbowl-sheet.png', 'assets/fd-eggbowl.jpg', 'assets/fd-oat-sheet.png', 'assets/fd-oat.jpg', 'assets/fd-salmon.jpg', 'assets/fd-shaker-sheet.png', 'assets/fd-shaker.jpg', 'assets/fd-steak-sheet.png', 'assets/fd-tomato-sheet.png', 'assets/g-abs.jpg', 'assets/g-back.jpg', 'assets/g-biceps.jpg', 'assets/g-calves.jpg', 'assets/g-chest.jpg', 'assets/g-glutes.jpg', 'assets/g-ham.jpg', 'assets/g-quads.jpg', 'assets/g-shoulders.jpg', 'assets/g-triceps.jpg', 'assets/muscle-forearms-v1.png', 'assets/hero-home.jpg', 'assets/ic/arm.png', 'assets/ic/barcode.png', 'assets/ic/bolt.png', 'assets/ic/bookmark.png', 'assets/ic/broccoli.png', 'assets/ic/calendar.png', 'assets/ic/close.png', 'assets/ic/crown.png', 'assets/ic/doc.png', 'assets/ic/dumbbell.png', 'assets/ic/egg.png', 'assets/ic/flame.png', 'assets/ic/gift.png', 'assets/ic/help.png', 'assets/ic/info.png', 'assets/ic/knight.png', 'assets/ic/medal.png', 'assets/ic/photo.png', 'assets/ic/pyramid.png', 'assets/ic/refresh.png', 'assets/ic/repeat.png', 'assets/ic/rice.png', 'assets/ic/ring.png', 'assets/ic/salmon.png', 'assets/ic/scan.png', 'assets/ic/search.png', 'assets/ic/settings.png', 'assets/ic/star.png', 'assets/ic/stats.png', 'assets/ic/steak.png', 'assets/ic/stopwatch.png', 'assets/ic/torso.png', 'assets/ic/trophy.png', 'assets/ic/wheat.png', 'assets/avatars/k-crimson-dead.jpg', 'assets/avatars/k-crimson-hurt.jpg', 'assets/avatars/k-crimson-norm.jpg', 'assets/avatars/k-crimson-ok.jpg', 'assets/avatars/k-crimson-tired.jpg', 'assets/avatars/k-ember-dead.jpg', 'assets/avatars/k-ember-hurt.jpg', 'assets/avatars/k-ember-norm.jpg', 'assets/avatars/k-ember-ok.jpg', 'assets/avatars/k-ember-tired.jpg', 'assets/avatars/k-iron-dead.jpg', 'assets/avatars/k-iron-hurt.jpg', 'assets/avatars/k-iron-norm.jpg', 'assets/avatars/k-iron-ok.jpg', 'assets/avatars/k-iron-tired.jpg', 'assets/avatars/k-orange-dead.jpg', 'assets/avatars/k-orange-hurt.jpg', 'assets/avatars/k-orange-norm.jpg', 'assets/avatars/k-orange-ok.jpg', 'assets/avatars/k-orange-tired.jpg', 'assets/avatars/k-steel-dead.jpg', 'assets/avatars/k-steel-hurt.jpg', 'assets/avatars/k-steel-norm.jpg', 'assets/avatars/k-steel-ok.jpg', 'assets/avatars/k-steel-tired.jpg', 'assets/avatars/q-blood-dead.jpg', 'assets/avatars/q-blood-hurt.jpg', 'assets/avatars/q-blood-norm.jpg', 'assets/avatars/q-blood-ok.jpg', 'assets/avatars/q-blood-tired.jpg', 'assets/avatars/q-crimson-dead.jpg', 'assets/avatars/q-crimson-hurt.jpg', 'assets/avatars/q-crimson-norm.jpg', 'assets/avatars/q-crimson-ok.jpg', 'assets/avatars/q-crimson-tired.jpg', 'assets/avatars/q-flame-dead.jpg', 'assets/avatars/q-flame-hurt.jpg', 'assets/avatars/q-flame-norm.jpg', 'assets/avatars/q-flame-ok.jpg', 'assets/avatars/q-flame-tired.jpg', 'assets/avatars/q-silver-dead.jpg', 'assets/avatars/q-silver-hurt.jpg', 'assets/avatars/q-silver-norm.jpg', 'assets/avatars/q-silver-ok.jpg', 'assets/avatars/q-silver-tired.jpg', 'assets/avatars/q-steel-dead.jpg', 'assets/avatars/q-steel-hurt.jpg', 'assets/avatars/q-steel-norm.jpg', 'assets/avatars/q-steel-ok.jpg', 'assets/avatars/q-steel-tired.jpg'
];
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

const root = new URL('./', self.location.href);
const required = new Map(SHELL.map(path => [new URL(path, root).pathname, path]));

async function usable(path, res) {
  if (!res || !res.ok || res.redirected || res.headers.get('content-length') === '0') return false;
  const mime = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (path === './' || path === 'index.html') {
    return mime === 'text/html' && (await res.clone().text()).slice(0, 2048).includes('<meta name="tapp-build" content="' + BUILD + '">');
  }
  if (/\.js$/.test(path)) return /^(text|application)\/(java|ecma)script$/.test(mime);
  return !!mime && mime !== 'text/html' && mime !== 'application/xhtml+xml' && mime !== 'text/plain';
}

async function inspect(cache, repair) {
  const missing = [];
  for (let i=0; i<SHELL.length; i+=12) {
    await Promise.all(SHELL.slice(i,i+12).map(async path => {
      if (await usable(path, await cache.match(path))) return;
      if (repair) {
        try {
          const res = await fetch(new URL(path, root).href, {cache:'reload'});
          if (await usable(path, res)) {
            await cache.put(path, res);
            return;
          }
        } catch { /* Leave unavailable files in the report. */ }
      }
      missing.push(path);
    }));
  }
  return {build:BUILD, total:SHELL.length, missing:missing.length, ready:missing.length===0};
}

self.addEventListener('message', function (e) {
  const legacy = e.data === 'tapp:offline';
  if (!e.ports[0] || (!legacy && e.data !== 'tapp:health' && e.data !== 'tapp:repair')) return;
  e.waitUntil(caches.open(SHELL_CACHE)
    .then(cache => inspect(cache, e.data === 'tapp:repair'))
    .then(result => e.ports[0].postMessage(legacy ? result.ready : result))
    .catch(() => e.ports[0].postMessage(false)));
});

self.addEventListener('install', function (e) {
  e.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    try {
      await cache.addAll(SHELL.map(path => new Request(new URL(path, root), {cache:'reload'})));
      if (!(await inspect(cache,false)).ready) throw new Error('Incomplete Tapp installation');
    } catch (error) {
      await caches.delete(SHELL_CACHE);
      throw error;
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys()
      .then(function (keys) { return Promise.all(keys.filter(function (k) { return /^trainlog-shell-v\d+$/.test(k) && k !== SHELL_CACHE; }).map(function (k) { return caches.delete(k); })); })
      .then(function () { return self.clients.claim(); })
  );
});

function timeout(ms) { return new Promise(function (_, reject) { setTimeout(function () { reject(new Error('timeout')); }, ms); }); }

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);

  if (url.origin === self.location.origin) {
    if (req.mode === 'navigate') {
      if (url.pathname !== root.pathname && url.pathname !== root.pathname + 'index.html') return;
      e.respondWith((async () => {
        const cache = await caches.open(SHELL_CACHE);
        try {
          const res = await Promise.race([fetch(req, {cache:'no-store'}), timeout(3500)]);
          // The server can inject fresh settings. Never mix a new document with old modules.
          if (await usable('index.html',res)) return res;
        } catch { /* Fall back to the installed build. */ }
        for (const path of ['index.html','./']) {
          const saved = await cache.match(path);
          if (await usable(path, saved)) return saved;
        }
        return Response.error();
      })());
      return;
    }
    const path = required.get(url.pathname);
    if (!path) return;
    e.respondWith((async () => {
      const cache = await caches.open(SHELL_CACHE);
      const hit = await cache.match(path);
      if (hit && await usable(path,hit)) return hit;
      const res = await fetch(req);
      if (await usable(path,res)) await cache.put(path,res.clone()).catch(()=>{});
      return res;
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
