/* ============================================================
   云顶助手 · 天赋（自然之力天赋/zaps）生成脚本
   数据源: CommunityDragon cdragon zh_cn.json 的 DA_18_ 系列条目
   用法:  node tools/genaugments.mjs [cdragon_zh.json 路径]
   输出:  tft-app/augments.js
     window.TFT_AUGS      天赋池（按基础名去重）
     window.TFT_AUG_PICKS 每套阵容的推荐 [主选, 次选1, 次选2]
   说明:  cdragon JSON 不进项目目录（23MB），从 Temp 读取；
          下载: curl -s --compressed -o cdragon_zh.json
                https://raw.communitydragon.org/latest/cdragon/tft/zh_cn.json
          版本大更新后重跑一次即可。
   ============================================================ */
import fs from 'fs';

const FILE = process.argv[2] || 'C:/Users/pxj19/AppData/Local/Temp/cdragon_zh.json';
const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const OUT = ROOT + 'augments.js';

const j = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const s18 = j.setData.find(d => d.mutator === 'TFTSet18');
if (!s18) { console.error('找不到 TFTSet18 数据'); process.exit(1); }

const da = j.items.filter(i =>
  /^DA_18/i.test(i.apiName || '') && i.isAugment === false && i.desc && i.name);

/* 清理 desc：占位符留白、去内部标记，再修中文语感 */
const clean = t => t
  .replace(/<Set18CharmUpgrade>|<\/Set18CharmUpgrade>/g, '')
  .replace(/<[^>]+>/g, '')
  .replace(/@[A-Za-z0-9_{}]+(\*\d+)?@/g, '')
  .replace(/\s+/g, ' ')
  .replace(/获得%/g, '获得')
  .replace(/(?<![0-9.%])%/g, '')
  .replace(/在战斗8?秒?之后/g, '战斗中后期')
  .replace(/在(\d+)秒后/g, '战斗后期')
  .replace(/在秒后/g, '战斗后期')
  .replace(/最先次刷新/g, '最先几次刷新')
  .replace(/每秒，晕眩敌人秒/g, '周期性晕眩敌人')
  .replace(/持续(\d+)秒/g, '持续数秒')
  .replace(/持续秒/g, '持续数秒')
  .replace(/获得个/g, '获得数个')
  .replace(/获得金币/g, '获得额外金币')
  .replace(/获得经验值/g, '获得额外经验')
  .replace(/\s{2,}/g, ' ')
  .trim();

/* 按基础名分组（去 _Upgrade/_Prismatic 后缀），优先取数字写死的 desc */
const groups = {};
for (const it of da) {
  const base = it.apiName.replace(/^DA_18_/, '').replace(/_Upgrade$|_Prismatic$|Upgrade$/, '');
  (groups[base] ||= []).push(it);
}
const pool = {};
for (const [base, arr] of Object.entries(groups)) {
  arr.sort((a, b) =>
    (b.desc.includes('@') ? 1 : 0) - (a.desc.includes('@') ? 1 : 0) ||
    a.desc.length - b.desc.length);
  const best = arr[0];
  pool[base] = { n: best.name, d: clean(best.desc) };
}

/* 每套阵容的天赋推荐 [主选, 次选1, 次选2] —— 按打法手工校准 */
const PICKS = {
  /* 上九运营 / 五费队：经济与升人 */
  draven:            ['MercenaryForce', 'Experienced', 'CircleofElders'],
  brawler_ezreal:    ['Experienced', 'CircleofElders', 'MercenaryForce'],
  kaylesolar:        ['UltraAscension', 'Moonrise', 'GroveArmor'],

  /* 八人口运营：按主 C 属性配 */
  ahri:              ['Drizzle', 'AllFours', 'GroveArmor'],
  blossom_ahri:      ['Drizzle', 'AllFours', 'VerdantVitality'],
  forest_ahri:       ['AllFours', 'Drizzle', 'GroveArmor'],
  zyra:              ['Drizzle', 'AllFours', 'VerdantVitality'],
  spellweaver_morgana: ['Drizzle', 'AllFours', 'VerdantVitality'],
  nidalee:           ['Hummingbird', 'BackrowStar', 'Supercritical'],
  aphelios:          ['Hummingbird', 'KillingFrenzy', 'BackrowStar'],
  primal_sivir:      ['Hummingbird', 'AllFours', 'BackrowStar'],
  kogmaw:            ['AllThrees', 'Propagate', 'Resistant'],
  brawler_sett:      ['AllFours', 'GiantGrowth', 'VerdantVitality'],
  defender_azir:     ['AllThrees', 'Drizzle', 'GroveArmor'],
  verdict_azir:      ['AllThrees', 'Drizzle', 'GroveArmor'],

  /* 赌狗 / 慢 D：对准主 C 费用的商店天赋 + 复制体 */
  yunara:            ['AllOnes', 'Starfall', 'Propagate'],
  riftblue:          ['AllOnes', 'Propagate', 'Mitosis'],
  varus:             ['AllOnes', 'Starfall', 'BackrowStar'],
  akali:             ['AllThrees', 'Starfall', 'Propagate'],
  elise:             ['AllTwos', 'Propagate', 'Starfall'],
  karma:             ['AllOnes', 'Starfall', 'VerdantVitality'],
  xiakayle:          ['AllTwos', 'AllOnes', 'Propagate'],
  kaylesniper:       ['AllTwos', 'Starfall', 'BackrowStar'],
  xiaopao:           ['AllThrees', 'Propagate', 'Drizzle'],
  riftbeast_warwick: ['AllTwos', 'GiantGrowth', 'BarkArmor'],
  brawler_crimsonraptor: ['AllThrees', 'Drizzle', 'Propagate'],
  juggernaut_masteryi_ad: ['AllThrees', 'BackrowStar', 'Hummingbird'],
  primal_caitlyn:    ['AllTwos', 'BackrowStar', 'KillingFrenzy'],
  slayer_yunara:     ['AllTwos', 'Starfall', 'Propagate'],
  defender_veigar:   ['AllOnes', 'Propagate', 'Mitosis'],
  brawler_teemo:     ['AllTwos', 'Drizzle', 'VerdantVitality'],
  juggernaut_karma:  ['AllOnes', 'Starfall', 'Moonrise'],
  rushi_akali:       ['AllOnes', 'Propagate', 'KillingFrenzy'],
  yodel_veigar:      ['AllOnes', 'Propagate', 'Freeroller'],

  /* 特殊 */
  khazix:            ['HeatedRivalry', 'Supercritical', 'KillingFrenzy'],
  cassio:            ['Resistant', 'Drizzle', 'VerdantVitality'],
};

/* 校验 picks 都存在 */
let miss = 0;
for (const [cid, keys] of Object.entries(PICKS)) {
  keys.forEach(k => { if (!pool[k]) { console.error('缺天赋:', cid, k); miss++; } });
}

const js =
  '/* ============================================================\n' +
  '   云顶助手 · 天赋（自然之力天赋）数据（自动生成，勿手改）\n' +
  '   重新生成: node tools/genaugments.mjs  （数据源 cdragon zh_cn.json）\n' +
  '   ============================================================ */\n' +
  'window.TFT_AUGS = ' + JSON.stringify(pool) + ';\n' +
  'window.TFT_AUG_PICKS = ' + JSON.stringify(PICKS) + ';\n';
fs.writeFileSync(OUT, js);

console.log('天赋池:', Object.keys(pool).length, '个（基础名去重）');
console.log('阵容推荐:', Object.keys(PICKS).length, '套, 缺失引用:', miss);
console.log('✅ 已生成', OUT);
