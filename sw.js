/* 云顶助手 离线缓存：静态资源网络优先、缓存兜底；云端接口与英雄头像 CDN 一律不拦 */
const CACHE = 'tft-helper-v40';
const ASSETS = [
  './', './index.html', './board.html', './patchnote.html', './install.html',
  './nav.js', './auth.js', './cloud-sdk.js', './install.js', './stats.js', './leaderboard.js', './hashlib.js', './augments.js', './comments.js', './compscloud.js', './pos.js', './patch.js', './i18n.js', './app-manifest.json', './app-icon-192.png', './app-icon-512.png', './apple-touch-icon.png', './apple-touch-icon-180.png'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()).catch(() => {})
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;          // Riot 头像 CDN 等第三方资源不拦
  if (url.pathname.startsWith('/.cloud/')) return;     // 云服务接口永远走网络
  /* HTML/JS 一律绕过浏览器 HTTP 缓存直接回源，防止 SW 的 fetch() 拿到手机缓存的旧页面 */
  const isDoc = e.request.mode === 'navigate' ||
    url.pathname.endsWith('.html') || url.pathname.endsWith('.js');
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
