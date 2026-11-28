/* 云顶助手 · 生成 Service Worker 资源清单与缓存版本
   用法：node tools/build-assets.mjs
   规则：扫描站内静态文件，计算内容哈希作为缓存名，避免手工改 v46。 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { COMPS } from '../js/data/comps.js';
import { PLANS } from '../js/data/comps.plans.js';
import { UNITS } from '../js/data/units.js';
import { TFT_AUGS } from '../js/data/augments.generated.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const SKIP_DIRS = new Set(['node_modules', '.git', 'tools', '_archive', '.trae']);
const SKIP_EXT = new Set(['.mjs', '.json']); // .json 只手动加入白名单
const EXT = new Set(['.html', '.js', '.css', '.png', '.jpg', '.jpeg', '.svg', '.ico', '.webp', '.woff2']);

const files = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      walk(full);
    } else {
      const ext = path.extname(entry.name).toLowerCase();
      if (!EXT.has(ext) || SKIP_EXT.has(ext)) continue;
      if (entry.name === 'sw.js') continue;
      files.push(path.relative(ROOT, full).replace(/\\/g, '/'));
    }
  }
}
walk(ROOT);

/* 只保留真正会被页面加载的资源 */
const ROOT_FILES = new Set([
  'index.html', 'board.html', 'manual.html', 'econ.html', 'patchnote.html', 'install.html', 'history.html',
  'auth.js', 'comments.js', 'install.js', 'update.js', 'i18n.js', 'nav.js', 'patch.js', 'pos.js', 'stats.js',
  'leaderboard.js', 'hashlib.js', 'augments.js',
  'app-manifest.json',
  'app-icon-192.png', 'app-icon-512.png', 'app-icon.ico',
  'apple-touch-icon.png', 'apple-touch-icon-180.png',
  'cover.jpg'
]);
const keep = files.filter(f => f.startsWith('css/') || f.startsWith('js/') || ROOT_FILES.has(f));

const assets = [...new Set(keep)].sort();
assets.unshift('./');

/* 内容哈希 → 缓存名 */
const hash = crypto.createHash('sha1');
for (const rel of assets) {
  if (rel === './') continue;
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) continue;
  hash.update(rel);
  hash.update(fs.readFileSync(full));
}
const version = hash.digest('hex').slice(0, 8);

/* 发布状态供页面监察；release.json 不参与自身哈希，避免循环依赖。 */
const statsText = fs.readFileSync(path.join(ROOT, 'stats.js'), 'utf8');
const statsMatch = statsText.match(/window\.TFT_STATS\s*=\s*(\{[\s\S]*\});?\s*$/);
if (!statsMatch) throw new Error('无法从 stats.js 读取统计元数据');
const stats = JSON.parse(statsMatch[1]);
let previousRelease = {};
try { previousRelease = JSON.parse(fs.readFileSync(path.join(ROOT, 'release.json'), 'utf8')); } catch {}
const release = {
  schemaVersion: 1,
  status: 'ready',
  build: version,
  season: 'S18',
  patch: stats.patch || null,
  dataUpdated: stats.updated || null,
  source: stats.src || 'tactics.tools',
  builtAt: new Date().toISOString(),
  counts: {
    compositions: COMPS.length,
    plans: Object.values(PLANS).filter(Boolean).length,
    units: UNITS.length,
    statGroups: new Set((stats.groups || []).map(g => g.id)).size,
    augments: Object.keys(TFT_AUGS).length
  },
  lastRun: previousRelease.lastRun || null
};
assets.push('release.json');
fs.writeFileSync(path.join(ROOT, 'release.json'), JSON.stringify(release, null, 2) + '\n', 'utf8');

const sw = `/* 云顶助手 离线缓存（自动生成，勿手改）
   生成命令：node tools/build-assets.mjs
   策略：静态资源网络优先、缓存兜底；云端接口与第三方 CDN 不拦 */
const CACHE = 'tft-helper-v${version}';
const ASSETS = ${JSON.stringify(assets, null, 2)};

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
`;

fs.writeFileSync(path.join(ROOT, 'sw.js'), sw);
console.log(`sw.js 已生成：${assets.length} 个资源，缓存版本 v${version}`);
console.log(assets.join('\n'));
