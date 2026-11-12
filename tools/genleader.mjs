/* ============================================================
   云顶助手 · leaderboard.js 生成脚本（最强王者实时榜单）
   数据源: https://tactics.tools/leaderboards 的 SSR __NEXT_DATA__
           props.pageProps.data.entries（全球前 1000 名，含各服王者）
   用法:  node tools/genleader.mjs
   说明:  1) 分服参数被源站忽略，只能取全球混排榜（国服不在其中）
          2) 「今日/昨日场次」由本脚本自己按快照差分算出：
             每次运行往 tools/leader-history.json 追加一条当日快照，
             今日场次 = 最新快照 − 当日最早快照；昨日场次 = 昨日末 − 前日末。
             所以需要每天跑两次（建议 09:00 / 21:00），首日无历史时显示 —
          3) 版本(patch)变化时自动清空历史（patchGames 会从 0 重新累计）
   ============================================================ */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = 'https://tactics.tools/leaderboards';
const HIST_FILE = path.join(ROOT, 'tools', 'leader-history.json');
const OUT_FILE = path.join(ROOT, 'leaderboard.js');
const LIMIT = 300;          // 榜单保留前 N 名（页面默认显示前 100）
const MAX_SNAPS = 24;       // 历史最多保留 24 条快照（约 12 天 × 2 次/天）

const REG_NAMES = {
  kr: '韩服', euw1: '欧服西部', eun1: '欧服东北', na1: '美服', br1: '巴西服',
  la1: '拉美北', la2: '拉美南', oc1: '太平洋', jp1: '日服', tr1: '土耳其',
  ru: '俄服', vn2: '越南', sg2: '新加坡', tw2: '中国台湾', me1: '中东',
};

/* 源站单位 id（da_18_maokai 形式）→ 中文名 */
const UNIT_CN = {
  da_amumu18: '阿木木', da_sentinel18: '苍蓝雕纹魔像', da_brambleback18: '绯红印记树怪',
  da_cinderling18: '绯红树怪', da_crimsonraptor18: '深红锋喙鸟', da_gromp18_ap: '魔沼蛙',
  da_gromp18_ad: '魔沼蛙', da_krug18: '远古石甲虫', da_murkwolf18: '暗影狼',
  da_scuttlecrab18: '峡谷迅捷蟹', da_18_sentry: '苍蓝哨戒', da_18_elderdragon: '远古巨龙',
  da_18_ahri: '阿狸', da_18_akali_ad: '阿卡丽', da_18_akali_ap: '阿卡丽', da_18_alistar: '阿利斯塔',
  da_18_alune: '拉露恩', da_18_amumu: '阿木木', da_18_aphelios: '厄斐琉斯', da_18_ashe: '艾希',
  da_18_azir: '阿兹尔', da_18_caitlyn: '凯特琳', da_18_camille: '卡蜜尔', da_18_cassiopeia: '卡西奥佩娅',
  da_18_diana: '黛安娜', da_18_draven: '德莱文', da_18_elise: '伊莉丝', da_18_ezreal: '伊泽瑞尔',
  da_18_fiddlesticks: '费德提克', da_18_gnar: '纳尔', da_18_gnarsmall: '纳尔', da_18_hecarim: '赫卡里姆',
  da_18_ivern: '艾翁', da_18_karma: '卡尔玛', da_18_kayle: '凯尔', da_18_kennen: '凯南',
  da_18_kobuko: '可酷伯', da_18_kogmaw_ad: '克格莫', da_18_kogmaw_ap: '克格莫', da_18_leblanc: '乐芙兰',
  da_18_leona: '蕾欧娜', da_18_lillia: '莉莉娅', da_18_lux_base: '拉克丝', da_18_lux_elderwood: '拉克丝',
  da_18_lux_moonbeam: '拉克丝', da_18_lux_blackthorn: '拉克丝', da_18_malphite: '墨菲特', da_18_maokai: '茂凯',
  da_18_masteryi_ad: '易', da_18_masteryi_ap: '易', da_18_morgana: '莫甘娜', da_18_nidalee_ap: '奈德丽',
  da_18_ornn: '奥恩', da_18_rakan: '洛', da_18_rammus: '拉莫斯', da_18_reksai: '雷克塞',
  da_18_rengar: '雷恩加尔', da_18_sejuani: '瑟庄妮', da_18_sett: '瑟提', da_18_shen: '慎',
  da_18_sivir: '希维尔', da_18_soraka: '索拉卡', da_18_taric: '塔里克', da_18_teemo: '提莫',
  da_18_tristana: '崔丝塔娜', da_18_varus: '韦鲁斯', da_18_veigar: '维迦', da_18_vi: '蔚',
  da_18_warwick: '沃里克', da_18_xayah: '霞', da_18_yorick: '约里克', da_18_yunara: '芸阿娜',
  da_18_zyra: '婕拉',
};

const pad = n => String(n).padStart(2, '0');
function nowBJT() {
  const d = new Date(Date.now() + 8 * 3600e3);
  return {
    date: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`,
    time: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`,
    ts: Date.now(),
  };
}

async function fetchEntries() {
  const res = await fetch(SRC, {
    headers: {
      'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
      'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8',
    },
    signal: AbortSignal.timeout(90000),
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const html = await res.text();
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) throw new Error('未找到 __NEXT_DATA__（源站结构可能变了）');
  const pp = JSON.parse(m[1]).props?.pageProps;
  const data = pp?.data;
  if (!data || !Array.isArray(data.entries) || !data.entries.length) throw new Error('entries 为空');
  return data;
}

function loadHist(patch) {
  try {
    const h = JSON.parse(fs.readFileSync(HIST_FILE, 'utf8'));
    if (h.patch === patch && Array.isArray(h.snaps)) return h;
  } catch (e) { /* 首次运行或文件损坏 */ }
  return { patch, snaps: [] };
}

function delta(snaps, key) {
  const today = nowBJT().date;
  const latest = snaps[snaps.length - 1];
  const val = s => (s && s.v && s.v[key] != null ? s.v[key] : null);

  /* 今日基准：当天最早一条；当天只有一条则用昨天及以前的最后一条 */
  const todays = snaps.filter(s => s.d === today);
  const prevAll = snaps.filter(s => s.d < today);
  const base = todays.length > 1 ? todays[0] : (prevAll.length ? prevAll[prevAll.length - 1] : null);
  const gl = val(latest), gb = val(base);
  const t = (gl != null && gb != null) ? Math.max(0, gl - gb) : null;

  /* 昨日：昨天最后一条 − 昨天之前最后一条 */
  const days = [...new Set(snaps.map(s => s.d))].filter(d => d < today).sort();
  const yd = days[days.length - 1];
  let y = null;
  if (yd) {
    const ys = snaps.filter(s => s.d === yd);
    const yEnd = val(ys[ys.length - 1]);
    const before = snaps.filter(s => s.d < yd);
    const yStart = val(before[before.length - 1]);
    if (yEnd != null && yStart != null) y = Math.max(0, yEnd - yStart);
  }
  return { t, y };
}

(async () => {
  const now = nowBJT();
  console.log(`抓取 ${SRC} …`);
  const data = await fetchEntries();
  const entries = data.entries;
  console.log(`  ${entries.length} 名玩家 / date=${data.date}`);

  const patch = entries[0]?.patch || 0;
  const hist = loadHist(patch);
  if (hist.patch !== patch) { hist.patch = patch; hist.snaps = []; }

  /* 追加本次快照（只存前 LIMIT 名，够算差额） */
  const top = entries.slice().sort((a, b) => a.num - b.num).slice(0, LIMIT);
  const snapV = {};
  for (const e of top) snapV[`${e.playerName}#${e.tag}`] = e.patchGames ?? null;
  /* 同一天多次运行：保留最后一条为准（覆盖同日同日期的旧快照，避免体积膨胀） */
  const sameDayIdx = hist.snaps.findIndex(s => s.d === now.date);
  const snap = { ts: now.ts, d: now.date, tm: now.time, v: snapV };
  if (sameDayIdx >= 0) {
    /* 当天已有快照时保留最早那条做基准，最后追加新的 */
    hist.snaps.push(snap);
  } else {
    hist.snaps.push(snap);
  }
  /* 只保留最近的快照数量 */
  if (hist.snaps.length > MAX_SNAPS) hist.snaps = hist.snaps.slice(-MAX_SNAPS);

  const out = top.map(e => {
    const key = `${e.playerName}#${e.tag}`;
    const { t, y } = delta(hist.snaps, key);
    const units = (e.mostPlayedUnits || []).slice(0, 5).map(u => ({
      i: u, n: UNIT_CN[String(u).toLowerCase()] || String(u),
    }));
    return {
      r: e.num + 1,
      id: e.playerName,
      tag: e.tag,
      reg: e.region,
      lp: Array.isArray(e.rank) ? e.rank[1] : null,
      g: e.patchGames ?? null,
      t, y,
      u: units,
    };
  });

  const regCount = {};
  out.forEach(e => { regCount[e.reg] = (regCount[e.reg] || 0) + 1; });
  const regions = Object.entries(regCount)
    .sort((a, b) => b[1] - a[1])
    .map(([k, c]) => ({ k, name: REG_NAMES[k] || k.toUpperCase(), c }));

  const doc = {
    patch: String(patch),
    date: data.date || '',
    updated: `${now.date} ${now.time}`,
    total: entries.length,
    kept: out.length,
    regions,
    entries: out,
  };

  const js = `/* ============================================================
   云顶助手 · 最强王者实时榜单（自动生成，勿手改）
   来源 tactics.tools/leaderboards · 更新时间 ${doc.updated} (GMT+8)
   重新生成: node tools/genleader.mjs   （建议每天两次：09:00 / 21:00）
   字段: r 名次 / id+tag=Riot ID / reg 区域 / lp 胜点 / g 本版本场次
         t 今日场次 / y 昨日场次（由两次快照差分得出，首日无历史为 null）
         u 常用棋子 [{i:源站id, n:中文名}]
   注: 国服(腾讯服)不在统计源内；「今日/昨日场次」为本工具本地差分统计
   ============================================================ */
window.TFT_LEADER = ${JSON.stringify(doc)};
`;
  fs.writeFileSync(OUT_FILE, js, 'utf8');
  fs.writeFileSync(HIST_FILE, JSON.stringify(hist), 'utf8');

  const filled = out.filter(e => e.t != null).length;
  console.log(`✅ leaderboard.js 已生成：${out.length} 名 / ${regions.length} 个区域 / 今日场次有值 ${filled} 人`);
  console.log(`   历史快照 ${hist.snaps.length} 条（patch ${patch}）`);
  console.log(`   榜单头名：${out[0].id}#${out[0].tag} ${out[0].lp}LP (${REG_NAMES[out[0].reg] || out[0].reg})`);
})().catch(err => {
  console.error('❌ 生成失败（保留旧 leaderboard.js）：', err.message);
  process.exit(1);
});
