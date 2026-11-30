/* 云顶助手 离线缓存（自动生成，勿手改）
   生成命令：node tools/build-assets.mjs
   策略：静态资源网络优先、缓存兜底；云端接口与第三方 CDN 不拦 */
const CACHE = 'tft-helper-v8cde6a93';
const ASSETS = [
  "./",
  "app-icon-192.png",
  "app-icon-512.png",
  "app-icon.ico",
  "apple-touch-icon-180.png",
  "apple-touch-icon.png",
  "augments.js",
  "auth.js",
  "board.html",
  "comments.js",
  "cover.jpg",
  "css/base.css",
  "css/board.css",
  "css/components.css",
  "css/history.css",
  "css/tokens.css",
  "css/visual-boost.css",
  "econ.html",
  "hashlib.js",
  "history.html",
  "i18n.js",
  "index.html",
  "install.html",
  "install.js",
  "js/components/bottom-nav.js",
  "js/core/config.js",
  "js/data/aug-rules.js",
  "js/data/augments.generated.js",
  "js/data/comps.js",
  "js/data/comps.plans.js",
  "js/data/items.js",
  "js/data/stats.generated.js",
  "js/data/units.js",
  "js/pages/board.js",
  "js/pages/history.js",
  "js/services/augments.js",
  "js/services/items.js",
  "js/services/legacy-data.js",
  "js/services/matches.js",
  "js/services/storage.js",
  "leaderboard.js",
  "manual.html",
  "nav.js",
  "patch.js",
  "patchnote.html",
  "pos.js",
  "stats.js",
  "update.js",
  "release.json"
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => Promise.all(ASSETS.map(a => c.add(a).catch(() => null)))).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', e => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.startsWith('/.cloud/')) return;

  if (url.pathname.endsWith('/release.json')) {
    const releaseReq = new Request(new URL('release.json', self.registration.scope), { cache: 'no-store', credentials: 'same-origin' });
    e.respondWith(
      fetch(releaseReq).then(r => {
        if (r && r.ok) caches.open(CACHE).then(c => c.put(releaseReq, r.clone())).catch(() => {});
        return r;
      }).catch(() => caches.match(releaseReq).then(m => m || Response.error()))
    );
    return;
  }

  const isDoc = e.request.mode === 'navigate' ||
    url.pathname.endsWith('.html') || url.pathname.endsWith('.js') || url.pathname.endsWith('.css');
  const req = isDoc ? new Request(e.request.url, { cache: 'reload', credentials: 'same-origin' }) : e.request;

  e.respondWith(
    fetch(req).then(r => {
      if (r && r.ok) {
        const cp = r.clone();
        caches.open(CACHE).then(c => c.put(e.request, cp)).catch(() => {});
      }
      return r;
    }).catch(() =>
      caches.match(e.request, { ignoreSearch: true }).then(m => m || Response.error())
    )
  );
});
