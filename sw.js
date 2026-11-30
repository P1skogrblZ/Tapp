/* Офлайн-режим для T/app.
   Страница: сначала сеть (чтобы обновления приходили сами), при отсутствии связи берётся копия из памяти.
   Остальные файлы приложения и шрифты Google: из памяти, обновляются в фоне. */
const SHELL_CACHE = 'trainlog-shell-v52';
const FONT_CACHE = 'trainlog-fonts-v1';
const CATALOG_CACHE = 'trainlog-exercise-catalog-v1';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'favicon.svg',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png',
  'assets/avatar.png', 'assets/avatars/k-orange.jpg', 'assets/avatars/k-steel.jpg', 'assets/avatars/k-crimson.jpg', 'assets/avatars/k-ember.jpg', 'assets/avatars/k-iron.jpg', 'assets/avatars/q-steel.jpg', 'assets/avatars/q-crimson.jpg', 'assets/avatars/q-silver.jpg', 'assets/avatars/q-blood.jpg', 'assets/avatars/q-flame.jpg', 'assets/muscle-knight.webp', 'assets/trainlog-icon-sheet.webp', 'assets/ex-generic.svg', 'assets/ex-own.png', 'assets/ex-bb_raise.jpg', 'assets/ex-behind-sheet.png', 'assets/ex-behind.jpg', 'assets/ex-bench_bb-sheet.png', 'assets/ex-bench_bb.jpg', 'assets/ex-bulg.jpg', 'assets/ex-cable_row.jpg', 'assets/ex-calf-sheet.png', 'assets/ex-calf.jpg', 'assets/ex-crunch-sheet.png', 'assets/ex-crunch.jpg', 'assets/ex-curl_b-sheet.png', 'assets/ex-curl_b.jpg', 'assets/ex-db_press.jpg', 'assets/ex-deadlift-sheet.png', 'assets/ex-deadlift.jpg', 'assets/ex-dips-sheet.png', 'assets/ex-dips.jpg', 'assets/ex-hangleg-sheet.png', 'assets/ex-hangleg.jpg', 'assets/ex-hipthrust.jpg', 'assets/ex-incline_db.jpg', 'assets/ex-lat_raise.jpg', 'assets/ex-legcurl-sheet.png', 'assets/ex-legcurl.jpg', 'assets/ex-legext.jpg', 'assets/ex-legpress-sheet.png', 'assets/ex-legpress.jpg', 'assets/ex-lunge-sheet.png', 'assets/ex-lunge.jpg', 'assets/ex-oh_tri.jpg', 'assets/ex-ohp_bb-sheet.png', 'assets/ex-ohp_bb.jpg', 'assets/ex-pulldown-sheet.png', 'assets/ex-pulldown.jpg', 'assets/ex-pullup-sheet.png', 'assets/ex-pullup.jpg', 'assets/ex-pushdown-sheet.png', 'assets/ex-pushdown.jpg', 'assets/ex-pushup.jpg', 'assets/ex-rdl.jpg', 'assets/ex-row_bb-sheet.png', 'assets/ex-row_bb.jpg', 'assets/ex-seated_row-sheet.png', 'assets/ex-seated_row.jpg', 'assets/ex-sh_db.jpg', 'assets/ex-squat_bb-sheet.png', 'assets/ex-squat_bb.jpg', 'assets/ex-stepup.jpg', 'assets/fd-apple-sheet.png', 'assets/fd-apple.jpg', 'assets/fd-avocado-sheet.png', 'assets/fd-banana-sheet.png', 'assets/fd-banana.jpg', 'assets/fd-bar-sheet.png', 'assets/fd-bar.jpg', 'assets/fd-berries-sheet.png', 'assets/fd-broc-sheet.png', 'assets/fd-broc.jpg', 'assets/fd-chicken-sheet.png', 'assets/fd-chicken.jpg', 'assets/fd-eggbowl-sheet.png', 'assets/fd-eggbowl.jpg', 'assets/fd-oat-sheet.png', 'assets/fd-oat.jpg', 'assets/fd-salmon.jpg', 'assets/fd-shaker-sheet.png', 'assets/fd-shaker.jpg', 'assets/fd-steak-sheet.png', 'assets/fd-tomato-sheet.png', 'assets/g-abs.jpg', 'assets/g-back.jpg', 'assets/g-biceps.jpg', 'assets/g-calves.jpg', 'assets/g-chest.jpg', 'assets/g-glutes.jpg', 'assets/g-ham.jpg', 'assets/g-quads.jpg', 'assets/g-shoulders.jpg', 'assets/g-triceps.jpg', 'assets/hero-home.jpg'
];
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(SHELL_CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys()
      .then(function (keys) { return Promise.all(keys.filter(function (k) { return k !== SHELL_CACHE && k !== FONT_CACHE && k !== CATALOG_CACHE; }).map(function (k) { return caches.delete(k); })); })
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
      e.respondWith(
        Promise.race([fetch(req, { cache: 'no-store' }), timeout(3500)])
          .then(function (res) {
            var copy = res.clone();
            caches.open(SHELL_CACHE).then(function (c) { c.put('index.html', copy); });
            return res;
          })
          .catch(function () {
            return caches.match('index.html').then(function (hit) { return hit || caches.match('./'); });
          })
      );
      return;
    }
    e.respondWith(
      caches.match(req, { ignoreSearch: true }).then(function (hit) {
        if (hit) return hit;
        return fetch(req).then(function (res) {
          if (res && res.ok) { var copy = res.clone(); caches.open(SHELL_CACHE).then(function (c) { c.put(req, copy); }); }
          return res;
        });
      })
    );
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
