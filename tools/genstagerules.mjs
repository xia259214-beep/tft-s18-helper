/* 云顶助手 · 海克斯（神火）出现阶段规则生成
   数据源：
     1) tftnote.com/en/set-18  —— 每个神火的 Appearance（出现回合区间）
     2) cdragon zh_cn.json     —— DA_18_ apiName（用于和中文天赋池对齐）
   用法：
     node tools/genstagerules.mjs [tftnote18_en.html] [cdragon_zh.json]
   输出：js/data/aug-rules.js
   说明：英文名与 apiName 规范化后一一对应；51 个基础天赋必须全部匹配，否则退出码 1。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HTML = process.argv[2] || 'C:/Users/pxj19/AppData/Local/Temp/tftnote18_en.html';
const CDRAGON = process.argv[3] || 'C:/Users/pxj19/AppData/Local/Temp/cdragon_zh.json';

const norm = s => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const roundNum = r => {
  const m = /^(\d+)-(\d+)$/.exec(r || '');
  return m ? Number(m[1]) * 10 + Number(m[2]) : 0;
};

/* 把 tftnote 的 Appearance 文本解析成区间数组 */
function parseAppearance(raw) {
  const text = (raw || '').replace(/[–—]/g, '-').trim();
  const parts = text.split('·').map(s => s.trim()).filter(Boolean);
  const ranges = [];
  for (const part of parts) {
    let m = part.match(/^(\d+-\d+)\s*-\s*(\d+-\d+)$/);
    if (m) { ranges.push([m[1], m[2]]); continue; }
    m = part.match(/^(\d+-\d+)\s+onward$/i);
    if (m) { ranges.push([m[1], null]); continue; }
    m = part.match(/^(\d+-\d+)$/);
    if (m) { ranges.push([m[1], m[1]]); continue; }
    throw new Error('无法解析出现阶段：' + part);
  }
  return ranges;
}

function toText(ranges) {
  return ranges.map(([f, t]) => t ? (t === f ? f : `${f}~${t}`) : `${f} 起`).join(' · ');
}

const html = fs.readFileSync(HTML, 'utf8');
const cards = html.match(/<article class="set18-wisp-card"[\s\S]*?<\/article>/g) || [];
if (!cards.length) throw new Error('tftnote 页面没有解析到神火卡片');

const wisps = cards.map(c => ({
  name: ((c.match(/<h5>([\s\S]*?)<\/h5>/) || [])[1] || '').trim(),
  appearance: ((c.match(/__appearance"><strong>[\s\S]*?<\/strong><span>([\s\S]*?)<\/span>/) || [])[1] || '').trim()
}));

const j = JSON.parse(fs.readFileSync(CDRAGON, 'utf8'));
const da = j.items.filter(i => /^DA_18/i.test(i.apiName || '') && i.isAugment === false && i.desc && i.name);
const baseOf = api => api.replace(/^DA_18_/, '').replace(/_Upgrade$|_Prismatic$|Upgrade$/, '');
const baseKeys = [...new Set(da.map(i => baseOf(i.apiName)))];
const byNorm = new Map(baseKeys.map(k => [norm(k), k]));

const rules = {};
for (const w of wisps) {
  const key = byNorm.get(norm(w.name));
  if (!key || rules[key]) continue;
  const ranges = parseAppearance(w.appearance);
  rules[key] = { text: toText(ranges), ranges };
}

const missing = baseKeys.filter(k => !rules[k]);
if (missing.length) {
  console.error('以下天赋没有匹配到出现阶段：' + missing.join(', '));
  process.exit(1);
}

const body = Object.fromEntries(baseKeys.map(k => [k, rules[k]]));
const out = `/* ============================================================
   云顶助手 · 海克斯（神火）出现阶段规则（自动生成，勿手改）
   生成命令：node tools/genstagerules.mjs
   数据源：tftnote.com/en/set-18（Appearance）+ cdragon DA_18 名称对齐
   结构：{ key: { text: 展示文本, ranges: [[起始回合, 结束回合|null]] } }
   回合格式：阶段-回合，如 2-1；结束为 null 表示此后一直出现。
   ============================================================ */
export const AUG_STAGE_RULES = ${JSON.stringify(body, null, 2)};
`;

fs.writeFileSync(path.join(ROOT, 'js/data/aug-rules.js'), out);
console.log(`已生成 js/data/aug-rules.js：${Object.keys(body).length} 条阶段规则`);
console.log(Object.entries(body).slice(0, 12).map(([k, v]) => `${k} => ${v.text}`).join('\n'));
