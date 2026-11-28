/* ============================================================
   云顶助手 · hashlib.js 生成脚本（本地棋子识别指纹库）
   原理: 对每个棋子生成两套参照图（游戏内棋盘脸图 + 头像 tileIcon），
         各缩放到小尺寸灰度图后算感知哈希（aHash 16×16 + dHash 8×9）。
   运行: node tools/genhash.mjs
   依赖: npm i jimp@0.22.12 （在 tft-app 上层目录已装）
   输出: tft-app/hashlib.js  →  window.TFT_HASHLIB = [{n:名字, t:'face'|'tile', h:[hex,hex]}]
   ============================================================ */
import fs from 'fs';
import path from 'path';
import https from 'https';
import { fileURLToPath } from 'url';
import sharp from 'sharp';

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(APP, 'hashlib.js');

/* 1. 从 genstats.mjs 提取 API 单位 id → 中文名（face 图 id 与 API id 同名，仅大小写） */
const gs = fs.readFileSync(path.join(APP, 'tools', 'genstats.mjs'), 'utf8');
const apiMap = [];
for (const m of gs.matchAll(/'(DA_[A-Za-z0-9_]+)'\s*:\s*'([^']+)'/g)) {
  apiMap.push({ id: m[1].toLowerCase(), n: m[2] });
}
console.log('API 单位映射:', apiMap.length, '条');

/* 2. 从棋盘页模块提取 中文名 → tileIcon URL */
const boardModule = fs.readFileSync(path.join(APP, 'js', 'pages', 'board.js'), 'utf8');
const iconMatch = boardModule.match(/const TFT_ICON = \{[\s\S]*?\};/);
if (!iconMatch) throw new Error('未在 js/pages/board.js 找到 TFT_ICON 映射');
const iconBlock = iconMatch[0];
const tileMap = [];
for (const m of iconBlock.matchAll(/'([^']+)':\s*'([^']+)'/g)) {
  tileMap.push({ n: m[1], url: m[2] });
}
console.log('tileIcon 映射:', tileMap.length, '条');

/* 3. 下载图片 */
function download(url) {
  return new Promise((resolve, reject) => {
    const get = (u, redirects) => {
      https.get(u, { headers: { 'user-agent': 'Mozilla/5.0', 'accept': 'image/*' }, timeout: 30000 }, res => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirects < 5) {
          res.resume();
          const next = new URL(res.headers.location, u).toString();
          return get(next, redirects + 1);
        }
        if (res.statusCode !== 200) { res.resume(); return reject(new Error('HTTP ' + res.statusCode + ' ' + u)); }
        const chunks = [];
        res.on('data', d => chunks.push(d));
        res.on('end', () => resolve(Buffer.concat(chunks)));
        res.on('error', reject);
      }).on('error', reject);
    };
    get(url, 0);
  });
}

/* 4. 感知哈希 */
async function resizeGray(buf, w, h) {
  /* 先裁掉边缘（与识别端块采样一致：左右 8%、上 6%、下 18%），再最近邻缩放保证哈希路径一致 */
  const meta = await sharp(buf).metadata();
  const l = Math.round(meta.width * .08), t = Math.round(meta.height * .06);
  const bw = Math.round(meta.width * (1 - .08 - .08)), bh = Math.round(meta.height * (1 - .06 - .18));
  const { data } = await sharp(buf).extract({ left: l, top: t, width: bw, height: bh })
    .resize(w, h, { kernel: 'nearest' }).grayscale().raw().toBuffer({ resolveWithObject: true });
  const out = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) out[i] = data[i];
  return out;
}
function aHash(pix, size) {
  const mean = pix.reduce((a, b) => a + b, 0) / pix.length;
  let hex = '';
  for (let i = 0; i < size * size; i += 4) {
    let v = 0;
    for (let j = 0; j < 4 && i + j < size * size; j++) v = (v << 1) | (pix[i + j] > mean ? 1 : 0);
    hex += v.toString(16).padStart(1, '0');
  }
  return hex;
}
function dHash(pix, w, h) {   /* 9x8 横向差分 → 64bit */
  let hex = '';
  for (let i = 0; i < 64; i += 4) {
    let v = 0;
    for (let j = 0; j < 4 && i + j < 64; j++) {
      const idx = i + j;
      const y = Math.floor(idx / (w - 1)), x = idx % (w - 1);
      v = (v << 1) | (pix[y * w + x] > pix[y * w + x + 1] ? 1 : 0);
    }
    hex += v.toString(16);
  }
  return hex;
}

/* 5. 主流程 */
const out = [];
let faceOk = 0, faceFail = 0, tileOk = 0, tileFail = 0;
const seen = new Set();

for (const u of apiMap) {
  if (seen.has(u.id)) continue;
  seen.add(u.id);
  try {
    const buf = await download(`https://ap.tft.tools/img/gg17/face/${u.id}.jpg`);
    const a = aHash(await resizeGray(buf, 16, 16), 16);
    const d = dHash(await resizeGray(buf, 9, 8), 9, 8);
    out.push({ n: u.n, t: 'face', id: u.id, h: [a, d] });
    faceOk++;
  } catch (e) { faceFail++; console.log('  face 失败:', u.id, e.message); }
}

for (const t of tileMap) {
  const key = 'tile_' + t.n;
  if (seen.has(key)) continue;
  seen.add(key);
  try {
    const buf = await download(t.url);
    const a = aHash(await resizeGray(buf, 16, 16), 16);
    const d = dHash(await resizeGray(buf, 9, 8), 9, 8);
    out.push({ n: t.n, t: 'tile', h: [a, d] });
    tileOk++;
  } catch (e) { tileFail++; console.log('  tile 失败:', t.n, e.message); }
}

const js = `/* ============================================================
   云顶助手 · 本地棋子识别指纹库（自动生成，勿手改）
   重新生成: node tools/genhash.mjs
   每条: {n:棋子名, t:'face'(游戏内棋盘脸图)|'tile'(选牌头像), h:[aHash16x16, dHash9x8]}
   本地识别时对截图切块算哈希，与库内做汉明距离比对
   生成时间: ${new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}
   ============================================================ */
window.TFT_HASHLIB = ${JSON.stringify(out)};
`;
fs.writeFileSync(OUT, js, 'utf8');
console.log(`✅ hashlib.js 已生成：face ${faceOk} 成功/${faceFail} 失败，tile ${tileOk} 成功/${tileFail} 失败，共 ${out.length} 条指纹`);
