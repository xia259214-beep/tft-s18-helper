/* 云顶助手 · 数据抽取（一次性迁移 + 可重复校验）
   从现有 board.html / pos.js / augments.js / stats.js 抽出数据，
   合并为统一 schema 写入 js/data/，并生成快照。

   用法：
     node tools/extract-comps.mjs --comps        # 从 tools/legacy 重建阵容/站位/单位/装备
     node tools/extract-comps.mjs --modules-only # 只刷新统计与天赋模块（数据刷新时用）
*/
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MODULES_ONLY = process.argv.includes('--modules-only');
const FORCE_COMPS = process.argv.includes('--comps');
const SNAPSHOT_DATE = '2026-11-27';

const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

/* 迁移源：冻结在 tools/legacy/board.html，不再依赖线上页面 */
const LEGACY_BOARD = 'tools/legacy/board.html';
if (!fs.existsSync(path.join(ROOT, LEGACY_BOARD))) {
  throw new Error(`缺少迁移源 ${LEGACY_BOARD}，无法重建阵容数据`);
}

/* ---------- 从旧版 board.html 取纯数据对象 ---------- */
const boardSrc = read(LEGACY_BOARD);

function evalLiteral(source, pattern, label) {
  const m = source.match(pattern);
  if (!m) throw new Error(`未在 board.html 中找到 ${label}`);
  try {
    return vm.runInNewContext(`(${m[1]})`, Object.create(null), { timeout: 5000 });
  } catch (e) {
    throw new Error(`${label} 求值失败：${e.message}`);
  }
}

const ALL18 = evalLiteral(boardSrc, /const ALL18 = (\[[\s\S]*?\n\]);/, 'ALL18');
const RAW_COMPS = evalLiteral(boardSrc, /const COMPS = (\[[\s\S]*?\n\]);/, 'COMPS');
const BASE = evalLiteral(boardSrc, /const BASE = (\{[\s\S]*?\n\});/, 'BASE');
const ITDB = evalLiteral(boardSrc, /const ITDB = (\{[\s\S]*?\n\});/, 'ITDB');
const ALIAS = evalLiteral(boardSrc, /const ALIAS = (\{[^\n]*\});/, 'ALIAS');

/* ---------- 在沙箱里执行旧脚本，拿 window 全局 ---------- */
function loadGlobals(file) {
  const sandbox = { window: {}, document: { head: null }, console };
  vm.createContext(sandbox);
  vm.runInContext(read(file), sandbox, { timeout: 10000, filename: file });
  return sandbox.window;
}

const posWin = loadGlobals('pos.js');
const augWin = loadGlobals('augments.js');
const statsWin = loadGlobals('stats.js');

const POS = (posWin.TFT_POS && posWin.TFT_POS.POS) || posWin.TFT_POS || {};
const AUG_PICKS = augWin.TFT_AUG_PICKS || {};
const AUGS = augWin.TFT_AUGS || {};
const STATS = statsWin.TFT_STATS || {};

if (!Array.isArray(ALL18) || ALL18.length < 50) throw new Error('ALL18 数量异常：' + ALL18.length);
if (!Array.isArray(RAW_COMPS) || RAW_COMPS.length !== 36) throw new Error('COMPS 数量异常：' + RAW_COMPS.length);

/* ---------- 统一 schema ---------- */
const statsMap = STATS.map || {};
const compIds = new Set(RAW_COMPS.map(c => c.id));

const COMPS = RAW_COMPS.map((c, i) => ({
  id: c.id,
  seq: (i + 1) * 10,
  name: c.name,
  tierManual: null,
  style: c.style || '',
  tags: [],
  code: c.code || '',
  statsKey: statsMap[c.id] || null,
  traits: c.traits || [],
  units: (c.units || []).map(u => ({
    name: u.n,
    ddId: u.id === undefined ? null : u.id,
    cost: u.c,
    role: u.r || '',
    row: u.row === 1 ? 1 : 0,
    carry: !!u.carry,
    traits: u.t || [],
    items: (u.it || []).map(x => ({ name: x.n, kind: x.k || 'util' })),
    alt: u.alt || []
  })),
  text: {
    flow: c.flow || '',
    pos: c.pos || '',
    mistakes: c.mistakes || [],
    giveUp: c.giveUp || '',
    pivot: c.pivot || []
  },
  augPicks: AUG_PICKS[c.id] || [],
  meta: { legacyIds: [], verifiedAt: STATS.updated || '' }
}));

const PLANS = {};
for (const c of RAW_COMPS) {
  const p = POS[c.id];
  PLANS[c.id] = p
    ? {
        final: p.final || [],
        early: p.early || [],
        mid: p.mid || null,
        byLevel: p.byLevel || [],
        carousel: p.carousel || '',
        levelUp: p.levelUp || ''
      }
    : null;
}

const UNITS = ALL18.map(u => ({
  name: u.n,
  ddId: u.id === undefined ? null : u.id,
  cost: u.c,
  traits: u.t || [],
  ...(u.lum ? { lum: 1 } : {})
}));

const orphans = Object.keys(POS).filter(k => !compIds.has(k));
const missingPlans = [...compIds].filter(id => !POS[id]);
const nullStats = COMPS.filter(c => !c.statsKey).map(c => c.id);

/* ---------- 序列化 ---------- */
const HEADER = (what, cmd) => `/* ============================================================
   云顶助手 · ${what}（自动生成，勿手改）
   生成命令：${cmd}
   生成时间：${SNAPSHOT_DATE}
   ============================================================ */
`;

function js(name, value) {
  return `${HEADER(name, 'node tools/extract-comps.mjs')}export const ${name} = ${JSON.stringify(value, null, 2)};\n`;
}

const outputs = {};
const compsExist = fs.existsSync(path.join(ROOT, 'js/data/comps.js'));
const rebuildComps = FORCE_COMPS || !compsExist;

if (rebuildComps) {
  Object.assign(outputs, {
    'js/data/comps.js': js('COMPS', COMPS),
    'js/data/comps.plans.js': js('PLANS', PLANS),
    'js/data/units.js': js('UNITS', UNITS),
    'js/data/items.js': `${HEADER('装备数据', 'node tools/extract-comps.mjs')}export const BASE = ${JSON.stringify(BASE, null, 2)};

export const ITDB = ${JSON.stringify(ITDB, null, 2)};

export const ALIAS = ${JSON.stringify(ALIAS, null, 2)};

export const canon = n => ALIAS[n] || n;
`
  });
} else if (!MODULES_ONLY) {
  console.log('js/data/comps.js 已存在：只刷新统计与天赋模块（需要重建阵容数据请加 --comps）');
}

const statsSeen = new Set();
const statsGroups = (STATS.groups || []).filter(g => {
  if (statsSeen.has(g.id)) return false;
  statsSeen.add(g.id);
  return true;
});
const STATS_CLEAN = { ...STATS, groups: statsGroups };
outputs['js/data/stats.generated.js'] = `${HEADER('分服分段统计', 'node tools/genstats.mjs')}export const TFT_STATS = ${JSON.stringify(STATS_CLEAN, null, 2)};

export default TFT_STATS;
`;

const augSrc = read('augments.js')
  .replace(/\/\*[\s\S]*?\*\/\s*/, '')
  .replace(/window\.TFT_AUGS\s*=/, 'export const TFT_AUGS =')
  .replace(/window\.TFT_AUG_PICKS\s*=/, 'export const TFT_AUG_PICKS =');
outputs['js/data/augments.generated.js'] = `${HEADER('天赋数据', 'node tools/genaugments.mjs')}${augSrc}\n`;

const snapshot = {
  generatedAt: SNAPSHOT_DATE,
  counts: {
    comps: COMPS.length,
    plans: Object.values(PLANS).filter(Boolean).length,
    units: UNITS.length,
    augs: Object.keys(AUGS).length,
    augPicks: Object.keys(AUG_PICKS).length,
    statsGroups: (STATS.groups || []).length,
    statsMapKeys: Object.keys(statsMap).length
  },
  orphans,
  missingPlans,
  nullStats,
  comps: RAW_COMPS
};
if (rebuildComps) {
  outputs[`tools/snapshots/comps-${SNAPSHOT_DATE}.json`] = JSON.stringify(snapshot, null, 2) + '\n';
}

/* ---------- 写入 ---------- */
for (const [file, content] of Object.entries(outputs)) {
  const full = path.join(ROOT, file);
  const old = fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : null;
  if (old === content) continue;
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
  console.log(`[write] ${file}`);
}

if (rebuildComps) {
  console.log(`
阵容 ${COMPS.length} 套 · 站位 ${Object.values(PLANS).filter(Boolean).length} 套 · 单位 ${UNITS.length} · 天赋 ${Object.keys(AUGS).length}
统计组 ${(STATS.groups || []).length} · statsKey 为空 ${nullStats.length}（${nullStats.join('、') || '无'}）
缺少站位 ${missingPlans.length} 套：${missingPlans.join('、') || '无'}
孤儿站位 ${orphans.length} 条：${orphans.join('、') || '无'}
`);
}
