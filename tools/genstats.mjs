/* ============================================================
   云顶助手 · stats.js 生成脚本
   数据源: tactics.tools team-compositions API
   用法:  node tools/genstats.mjs          (全量刷新 5 段位 × 4 分服)
   说明:  rank 代码: 0=大师+ 1=钻石+ 2=翡翠+ 3=铂金+ 4=宗师+
          分服参数: ?region=kr|euw1|na1|oc1
          段位口径为「及以上」嵌套: 大师+⊂钻石+⊂翡翠+⊂铂金+; 宗师+⊂大师+
          tactics.tools 不提供铂金以下(黄金/白银/青铜/黑铁)数据
   ============================================================ */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PATCH = 16230;           // 18.7
/* 段位顺序按真实天梯升序排列：铂金+ → 翡翠+ → 钻石+ → 大师+ → 宗师+ */
const RANKS = [
  { code: 3, k: 'plat',    name: '铂金+' },
  { code: 2, k: 'emerald', name: '翡翠+' },
  { code: 1, k: 'dia',     name: '钻石+' },
  { code: 0, k: 'master',  name: '大师+' },
  { code: 4, k: 'grand',   name: '宗师+' },
];
const REGIONS = ['kr', 'euw1', 'na1', 'oc1'];

/* API 英文单位名 → 中文名（显式映射，含形态变体） */
const UNIT_MAP = {
  'DA_18_Ahri':'阿狸','DA_18_Akali_AD':'阿卡丽','DA_18_Alistar':'阿利斯塔','DA_18_Alune':'拉露恩',
  'DA_18_Aphelios':'厄斐琉斯','DA_18_Ashe':'艾希','DA_18_Azir':'阿兹尔','DA_18_Caitlyn':'凯特琳',
  'DA_18_Camille':'卡蜜尔','DA_18_Cassiopeia':'卡西奥佩娅','DA_18_Diana':'黛安娜',
  'DA_18_ElderDragon':'远古巨龙','DA_18_Elise':'伊莉丝','DA_18_Ezreal':'伊泽瑞尔',
  'DA_18_GnarSmall':'纳尔','DA_18_Hecarim':'赫卡里姆','DA_18_Ivern':'艾翁','DA_18_Kayle':'凯尔',
  'DA_18_Kennen':'凯南','DA_18_Kobuko':'可酷伯','DA_18_LeBlanc':'乐芙兰','DA_18_Leona':'蕾欧娜',
  'DA_18_Lillia':'莉莉娅','DA_18_Lux_Elderwood':'拉克丝','DA_18_Lux_Moonbeam':'拉克丝',
  'DA_18_Malphite':'墨菲特','DA_18_Maokai':'茂凯','DA_18_MasterYi_AD':'易','DA_18_Morgana':'莫甘娜',
  'DA_18_Ornn':'奥恩','DA_18_Rakan':'洛','DA_18_Rammus':'拉莫斯','DA_18_RekSai':'雷克塞',
  'DA_18_Rengar':'雷恩加尔','DA_18_Sejuani':'瑟庄妮','DA_18_Sentry':'苍蓝哨戒','DA_18_Sett':'瑟提',
  'DA_18_Shen':'慎','DA_18_Sivir':'希维尔','DA_18_Soraka':'索拉卡','DA_18_Teemo':'提莫',
  'DA_18_Tristana':'崔丝塔娜','DA_18_Varus':'韦鲁斯','DA_18_Veigar':'维迦','DA_18_Warwick':'沃里克',
  'DA_18_Xayah':'霞','DA_18_Yorick':'约里克','DA_18_Yunara':'芸阿娜','DA_18_Zyra':'婕拉',
  'DA_Amumu18':'阿木木','DA_Brambleback18':'绯红印记树怪','DA_Cinderling18':'绯红树怪',
  'DA_CrimsonRaptor18':'深红锋喙鸟','DA_Draven18':'德莱文','DA_Fiddlesticks18':'费德提克',
  'DA_Gromp18_AP':'魔沼蛙','DA_Karma18':'卡尔玛','DA_KogMaw18_AD':'克格莫','DA_Krug18':'远古石甲虫',
  'DA_Lux18_Base':'拉克丝','DA_Lux18_Blackthorn':'拉克丝','DA_Murkwolf18':'暗影狼',
  'DA_Nidalee18_AP':'奈德丽','DA_Scuttlecrab18':'峡谷迅捷蟹','DA_Sentinel18':'苍蓝雕纹魔像',
  'DA_Taric18':'塔里克','DA_Vi18':'蔚',
};

async function fetchJSON(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (r.ok) return await r.json();
    } catch (e) { console.error('  retry', i + 1, url, String(e).slice(0, 80)); }
    await new Promise(s => setTimeout(s, 1500));
  }
  throw new Error('fetch failed: ' + url);
}

/* 把一个 API group 聚合成 {games, place, top4, win} */
function aggregate(group) {
  const comps = [...(group.full?.comps || []), ...(group.children || []).flatMap(c => c.full?.comps || [])];
  let games = 0, placeW = 0, top4 = 0, win = 0;
  const seen = new Set();
  for (const c of comps) {
    const key = c.units.join('|');
    if (seen.has(key)) continue;          // full 与 children 可能重复
    seen.add(key);
    games += c.count; placeW += c.place * c.count; top4 += c.top4; win += c.win;
  }
  if (!games) return null;
  return { games, place: placeW / games, top4, win };
}

/* 主流程 */
const html = fs.readFileSync(path.join(ROOT, 'board.html'), 'utf8');
const statsSrc = fs.readFileSync(path.join(ROOT, 'stats.js'), 'utf8');
const docStart = statsSrc.indexOf('{', statsSrc.indexOf('window.TFT_STATS'));
const oldDoc = JSON.parse(statsSrc.slice(docStart, statsSrc.lastIndexOf('}') + 1));
const oldGroups = oldDoc.groups;
const oldMap = oldDoc.map || {};

console.log('抓取 5 段位大盘数据（分服数据在 full.regionDistribution 内）…');
const data = {};   // data[rankKey] = API 完整响应 {groups, count, place}
for (const r of RANKS) {
  const url = `https://api.tft.tools/team-compositions/${r.code}/${PATCH}`;
  process.stdout.write(`  rank${r.code} … `);
  const d = await fetchJSON(url);
  data[r.k] = d;
  console.log(`${d.groups.length} 组 / 总局数 ${d.count}`);
}

/* 单位集合匹配：stats 组 units(8 个中文名) vs API 各 comps 的单位集合
   评分用「交集 / 较小集合大小」（包容度），比 jaccard 宽容：API 变体常换 2-3 个挂件，
   jaccard 会掉到 0.5 以下而误判为无此阵容 */
function norm(units) { return units.map(u => UNIT_MAP[u] || u); }
function score(a, b) {
  const A = new Set(a), B = new Set(b);
  let inter = 0; for (const x of A) if (B.has(x)) inter++;
  return inter / Math.min(A.size, B.size);
}
/* 每个段位独立做贪心唯一匹配：组数随段位变化(26/29/31/31/26)，索引不通用 */
function compSets(groups) {
  const out = [];
  groups.forEach((g, gi) => {
    const comps = [...(g.full?.comps || []), ...(g.children || []).flatMap(c => c.full?.comps || [])];
    comps.forEach(c => out.push({ gi, set: norm(c.units), count: c.count }));
  });
  return out;
}
function matchRank(rankKey, statsGroups, sigOf) {
  const sets = compSets(data[rankKey].groups);
  const pairs = [];
  statsGroups.forEach((g, si) => sets.forEach(e => {
    const j = score(sigOf(g), e.set);
    if (j >= 0.6) pairs.push({ si, gi: e.gi, j });
  }));
  pairs.sort((a, b) => b.j - a.j);
  const usedS = new Set(), usedG = new Set(), res = {};
  for (const p of pairs) {
    if (usedS.has(p.si) || usedG.has(p.gi)) continue;
    usedS.add(p.si); usedG.add(p.gi);
    res[statsGroups[p.si].id] = { gi: p.gi, j: p.j };
  }
  return { res, nGroups: sets.length ? new Set(sets.map(e => e.gi)).size : 0 };
}
/* 两段式：先用铂金+（样本最全）锚定每套阵容；其余段位拿锚定的基准单位去对，
   保证五档指向同一套打法，不会因 stats 里的旧 unit 清单漂移而错配 */
const matches = {};   // matches[rankKey][statsId] = gi
const basePlat = matchRank('plat', oldGroups, g => g.units).res;
matches.plat = basePlat;
const anchor = {};    // statsId -> 铂金+ 命中组里最大 comp 的单位集
for (const g of oldGroups) {
  const gi = basePlat[g.id]?.gi;
  if (gi === undefined) continue;
  const gr = data.plat.groups[gi];
  const comps = [...(gr.full?.comps || []), ...(gr.children || []).flatMap(c => c.full?.comps || [])]
    .slice().sort((a, b) => b.count - a.count);
  if (comps[0]) anchor[g.id] = norm(comps[0].units);
}
for (const r of RANKS) {
  const res = r.k === 'plat' ? basePlat : matchRank(r.k, oldGroups, g => anchor[g.id] || g.units).res;
  matches[r.k] = res;
  const miss = oldGroups.filter(g => !(g.id in res)).map(g => g.id);
  console.log(`段位 ${r.name}: 匹配 ${Object.keys(res).length}/${oldGroups.length}${miss.length ? '  缺失: ' + miss.join(',') : ''}`);
}
/* 用铂金+ 主匹配做诊断输出 */
for (const g of oldGroups) {
  const m = matches.plat[g.id];
  console.log(`${g.id.padEnd(28)} -> plat group#${m ? m.gi : '—'}  score=${m ? m.j.toFixed(2) : 'x'}`);
}

/* 组装新 stats.js */
const now = new Date();
const updated = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
const regionsMeta = [{ k: 'kr', name: '韩服' }, { k: 'euw1', name: '欧服' }, { k: 'na1', name: '美服' }, { k: 'oc1', name: '太平洋' }];

const outGroups = oldGroups.map(g => {
  const s = {};
  for (const r of RANKS) {
    const gi = matches[r.k][g.id]?.gi;
    if (gi === undefined) continue;              // 该段位无此阵容（如宗师+/大师+ 只有 26 组）
    const f = data[r.k].groups[gi].full;
    if (!f || !f.count) continue;
    /* 分服数据来自 full.regionDistribution: [[region, 使用率(除以8×100), 平均名次], ...] */
    const reg = {};
    for (const [rg, pr, pl] of (f.regionDistribution || [])) {
      if (REGIONS.includes(rg) && pr > 0) reg[rg] = [+(pr / 8 * 100).toFixed(1), +pl.toFixed(2)];
    }
    s[r.k] = {
      play: +(f.count / data[r.k].count * 100).toFixed(2),
      place: +f.place.toFixed(2),
      top4: +(f.top4 / f.count * 100).toFixed(1),
      win: +(f.win / f.count * 100).toFixed(1),
      games: f.count,
      reg,
    };
  }
  return { ...g, s };
});

const ranksMeta = RANKS.map(r => ({
  k: r.k, name: r.name,
  sample: data[r.k].count,
}));

const doc = {
  patch: '18.7', src: 'tactics.tools', updated,
  ranks: ranksMeta, regions: regionsMeta, groups: outGroups, map: oldMap,
};
fs.writeFileSync(path.join(ROOT, 'stats.js'),
  `/* ============================================================\n` +
  `   云顶助手 · 分服分段时间数据（自动生成，勿手改）\n` +
  `   来源 tactics.tools team-compositions API · 版本 18.7 · ${updated}\n` +
  `   重新生成: node tools/genstats.mjs\n` +
  `   s[段位] = {play 使用率% / place 平均名次 / top4 前四率% / win 吃鸡率% / games 样本 / reg 分服[kr,euw1,na1,oc1]=[使用率,平均名次]}\n` +
  `   段位: 铂金+/翡翠+/钻石+/大师+/宗师+（由低到高，均为及以上口径，源站无铂金以下数据）\n` +
  `   ============================================================ */\n` +
  `window.TFT_STATS = ` + JSON.stringify(doc) + `;\n`);
console.log(`\n✅ stats.js 已生成: ${outGroups.length} 组 × ${Object.keys(RANKS).length} 段位, 更新日期 ${updated}`);
