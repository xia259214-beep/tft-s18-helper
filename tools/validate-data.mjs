/* 云顶助手 · 数据闸门
   用法：
     node tools/validate-data.mjs            # 报告问题，错误时退出码 1
     node tools/validate-data.mjs --strict   # 警告也算失败
     node tools/validate-data.mjs --json     # 机器可读输出
*/
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { COMPS } from '../js/data/comps.js';
import { PLANS } from '../js/data/comps.plans.js';
import { UNITS } from '../js/data/units.js';
import { BASE, ITDB, ALIAS, canon } from '../js/data/items.js';
import { TFT_STATS } from '../js/data/stats.generated.js';
import { TFT_AUGS } from '../js/data/augments.generated.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STRICT = process.argv.includes('--strict');
const JSON_OUT = process.argv.includes('--json');

const errors = [];
const warnings = [];
const notices = [];
const err = m => errors.push(m);
const warn = m => warnings.push(m);
const note = m => notices.push(m);

const unitByName = new Map(UNITS.map(u => [u.name, u]));
const statsGroups = TFT_STATS.groups || [];
const statsById = new Map();
for (const g of statsGroups) {
  if (statsById.has(g.id)) note(`统计组 id 重复：${g.id}（只取第一条）`);
  else statsById.set(g.id, g);
}

/* 占位型装备名（不是真实成装，只是描述） */
const PLACEHOLDER = /^(肉装|法系装|物理装|物理 \/ 攻速|物理\/攻速|按牌面补|种子位|法系输出|物理输出|法系输出装|肉装 \/ .*|不补|任意.*|捡.*|纯挂件|来谁上谁|法系)$/;

function checkItem(at, it) {
  if (!it || !it.name) { err(`${at}：存在无名装备`); return; }
  if (!['ad', 'ap', 'def', 'util', 'emblem'].includes(it.kind)) err(`${at}：装备「${it.name}」kind 非法（${it.kind}）`);
  const key = canon(it.name);
  if (BASE[key] || ITDB[key]) return;
  if (PLACEHOLDER.test(it.name) || /[→/]/.test(it.name)) return; // 描述性占位，允许
  warn(`${at}：装备「${it.name}」无法解析到 items.js`);
}

/* ---------- 1. 阵容主表 ---------- */
const ID_RE = /^[a-z][a-z0-9_]{2,32}$/;
const seenIds = new Set();
const seenSeq = new Set();
const legacyIds = new Set();

for (const c of COMPS) {
  const at = `阵容 ${c.id || '(无 id)'}`;
  if (!c.id || !ID_RE.test(c.id)) err(`${at}：id 不符合规范 ^[a-z][a-z0-9_]{2,32}$`);
  if (seenIds.has(c.id)) err(`${at}：id 重复`);
  seenIds.add(c.id);
  if (seenSeq.has(c.seq)) err(`${at}：seq 重复（${c.seq}）`);
  seenSeq.add(c.seq);
  for (const old of c.meta?.legacyIds || []) {
    if (legacyIds.has(old) || seenIds.has(old)) err(`${at}：legacyId 冲突 ${old}`);
    legacyIds.add(old);
  }

  if (!c.name) err(`${at}：缺少 name`);
  if (!Array.isArray(c.units) || c.units.length < 3) err(`${at}：units 少于 3 个`);
  if (!Array.isArray(c.traits) || !c.traits.length) err(`${at}：缺少 traits`);

  const names = new Set();
  let carryCount = 0;
  const carryItems = new Map();

  for (const u of c.units || []) {
    if (!u.name) { err(`${at}：存在无名单位`); continue; }
    if (names.has(u.name)) err(`${at}：单位重复 ${u.name}`);
    names.add(u.name);

    const master = unitByName.get(u.name);
    if (!master) err(`${at}：单位「${u.name}」不在 units.js 主表`);
    else {
      if (master.cost !== u.cost) err(`${at}：「${u.name}」费用不一致（阵容 ${u.cost} / 主表 ${master.cost}）`);
      const missingTrait = (u.traits || []).filter(t => !master.traits.includes(t));
      if (missingTrait.length) warn(`${at}：「${u.name}」羁绊不在主表：${missingTrait.join('、')}`);
    }

    if (u.carry) {
      carryCount++;
      for (const it of u.items || []) {
        const key = canon(it.name);
        const owner = carryItems.get(key);
        if (owner && owner !== u.name) err(`${at}：装备「${key}」同时挂给两个 C`);
        else carryItems.set(key, u.name);
      }
    }
    for (const it of u.items || []) checkItem(`${at} · ${u.name}`, it);
  }

  if (carryCount === 0) warn(`${at}：没有标记 carry 的主 C`);
  if (carryCount > 1) warn(`${at}：标记了 ${carryCount} 个主 C`);

  /* 天赋推荐 */
  if (!Array.isArray(c.augPicks) || c.augPicks.length !== 3) err(`${at}：augPicks 必须恰好 3 个`);
  else {
    if (new Set(c.augPicks).size !== 3) err(`${at}：augPicks 有重复`);
    for (const k of c.augPicks) if (!TFT_AUGS[k]) err(`${at}：天赋 ${k} 不在 TFT_AUGS`);
  }

  /* 统计映射 */
  if (c.statsKey && !statsById.has(c.statsKey)) err(`${at}：statsKey「${c.statsKey}」不在统计组中`);
  if (!c.statsKey) note(`${at}：暂无统计数据（statsKey = null）`);
}

/* ---------- 2. 站位 ---------- */
const planKeys = Object.keys(PLANS);
for (const id of seenIds) if (!(id in PLANS)) err(`站位：缺少阵容键 ${id}`);
for (const id of planKeys) if (!seenIds.has(id)) err(`站位：存在多余阵容键 ${id}`);

for (const [id, p] of Object.entries(PLANS)) {
  if (!p) { note(`站位 ${id}：暂无站位数据`); continue; }
  for (const zone of ['final', 'early', 'mid']) {
    if (p[zone] == null) continue;
    if (!Array.isArray(p[zone])) { err(`站位 ${id}.${zone}：不是数组`); continue; }
    for (const item of p[zone]) {
      if (!Array.isArray(item) || item.length < 3) { err(`站位 ${id}.${zone}：条目格式错误`); continue; }
      const [name, row, col] = item;
      if (!unitByName.has(name)) warn(`站位 ${id}.${zone}：单位「${name}」不在主表`);
      if (row !== 0 && row !== 1) err(`站位 ${id}.${zone}：「${name}」row 必须 0/1（${row}）`);
      if (!Number.isInteger(col) || col < 0 || col > 6) err(`站位 ${id}.${zone}：「${name}」col 必须 0-6（${col}）`);
    }
  }
  if (!Array.isArray(p.byLevel) || !p.byLevel.length) err(`站位 ${id}：byLevel 为空`);
  else {
    let last = 0;
    for (const row of p.byLevel) {
      if (!Number.isInteger(row.lv) || row.lv < 3 || row.lv > 10) err(`站位 ${id}.byLevel：等级非法 ${row.lv}`);
      if (row.lv <= last) err(`站位 ${id}.byLevel：等级未递增 ${row.lv}`);
      last = row.lv;
      if (!Array.isArray(row.units) || !row.units.length) err(`站位 ${id}.byLevel(${row.lv})：units 为空`);
      if (!row.note) warn(`站位 ${id}.byLevel(${row.lv})：note 为空`);
    }
  }
}

/* ---------- 3. 统计引用 ---------- */
const referenced = new Set(COMPS.map(c => c.statsKey).filter(Boolean));
for (const id of referenced) if (!statsById.has(id)) err(`统计：被引用但不存在的组 ${id}`);
for (const g of statsById.keys()) if (!referenced.has(g)) note(`统计：未被任何阵容引用的组 ${g}`);
for (const g of statsGroups) {
  for (const name of g.units || []) {
    if (!unitByName.has(name)) warn(`统计组 ${g.id}：单位「${name}」不在主表`);
  }
}

/* ---------- 4. 迁移期遗留扫描 ---------- */
function scan(dir, re) {
  const hits = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (['node_modules', '.git', 'snapshots'].includes(entry.name)) continue;
      hits.push(...scan(full, re));
    } else if (/\.(html|js)$/.test(entry.name)) {
      const text = fs.readFileSync(full, 'utf8');
      if (re.test(text)) hits.push(path.relative(ROOT, full));
    }
  }
  return hits;
}

const dupComps = scan(path.join(ROOT, 'js'), /const\s+COMPS\s*=\s*\[|window\.COMPS\s*=\s*\[/)
  .filter(f => !f.replace(/\\/g, '/').endsWith('js/data/comps.js'));
for (const f of dupComps) err(`js 目录存在第二处 COMPS 数据声明：${f}`);

const legacyComps = scan(ROOT, /const\s+COMPS\s*=\s*\[/).filter(f => f.endsWith('.html') && !f.startsWith('tools'));
for (const f of legacyComps) note(`迁移期旧数据仍在：${f}（P5 处理）`);

const shareHits = scan(path.join(ROOT, 'js'), /WMGGSW3OBW/)
  .filter(f => !f.replace(/\\/g, '/').endsWith('js/core/config.js'));
for (const f of shareHits) note(`分享码硬编码：${f}（应只在 js/core/config.js）`);

/* ---------- 输出 ---------- */
const result = {
  ok: errors.length === 0 && (!STRICT || warnings.length === 0),
  stats: {
    comps: COMPS.length,
    plans: Object.values(PLANS).filter(Boolean).length,
    units: UNITS.length,
    statsGroups: statsById.size,
    augs: Object.keys(TFT_AUGS).length
  },
  errors,
  warnings,
  notices
};

if (JSON_OUT) {
  console.log(JSON.stringify(result, null, 2));
} else {
  console.log(`数据规模：阵容 ${result.stats.comps} · 站位 ${result.stats.plans} · 单位 ${result.stats.units} · 统计组 ${result.stats.statsGroups} · 天赋 ${result.stats.augs}`);
  if (warnings.length) {
    console.log(`\n警告 ${warnings.length} 条：`);
    for (const w of warnings) console.log('  ! ' + w);
  }
  if (errors.length) {
    console.log(`\n错误 ${errors.length} 条：`);
    for (const e of errors) console.log('  x ' + e);
  }
  if (notices.length) {
    console.log(`\n提示 ${notices.length} 条（迁移期已知数据缺口，不算失败）：`);
    for (const n of notices) console.log('  · ' + n);
  }
  console.log(result.ok ? '\n校验通过。' : '\n校验未通过。');
}

process.exit(result.ok ? 0 : 1);
