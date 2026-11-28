/* ============================================================
   云顶助手 · 作战台（board）
   P2：从 board.html 内联脚本拆出，数据改为 js/data 统一数据源。
   页面入口：board.html
   ============================================================ */
import { DDRAGON } from '../core/config.js';
import { COMPS as DATA_COMPS } from '../data/comps.js';
import { PLANS } from '../data/comps.plans.js';
import { UNITS } from '../data/units.js';
import { BASE, ITDB, ALIAS, canon } from '../data/items.js';
import { toLegacyComps, toLegacyUnits } from '../services/legacy-data.js';
import { mountBottomNav } from '../components/bottom-nav.js';
import { itemConflicts, componentPriority } from '../services/items.js';
import { rankAugmentPicks, TAG_LABEL } from '../services/augments.js';
import { AUG_STAGE_RULES } from '../data/aug-rules.js';
import { readJSON, writeJSON } from '../services/storage.js';

/* 统一 schema → 现有渲染逻辑使用的旧字段（保证行为不变） */
const ALL18 = toLegacyUnits(UNITS);
const COMPS = toLegacyComps(DATA_COMPS);

/* 海克斯可用性判定所需的全量羁绊 / 弈子集合 */
const AUG_CTX = (() => {
  const allTraits = new Set();
  const allUnits = new Set(ALL18.map(u => u.n));
  for (const c of COMPS) {
    for (const t of c.traits || []) allTraits.add(Array.isArray(t) ? t[0] : t);
    for (const u of c.units || []) for (const t of u.t || []) allTraits.add(t);
  }
  return { allTraits, allUnits };
})();

/* 本局海克斯状态：当前位置 + 已选（localStorage 持久化，跨阵容保留） */
const AUG_STATE_KEY = 'tft_aug_state_v1';
const augState = (() => {
  const s = readJSON(AUG_STATE_KEY, { slot: 0, taken: [] });
  return {
    slot: Number(s && s.slot) || 0,
    taken: Array.isArray(s && s.taken) ? s.taken.filter(k => typeof k === 'string') : []
  };
})();
function saveAugState() { writeJSON(AUG_STATE_KEY, augState); }
/* ============================================================
   阵容数据
   u: { n 名称, id ddragon ID(null=野怪), c 费用, r 定位, row 0前排 1后排,
        carry 主C标记, t 提供羁绊, it 装备, alt 替代方案 }
   ============================================================ */



/* S18 全量官方单位表（74 个，CommunityDragon zh_cn 2026-11-08 拉取） */




/* ============================================================
   工具
   ============================================================ */
const $ = id => document.getElementById(id);
const COST_COLOR = {1:'var(--c1)',2:'var(--c2)',3:'var(--c3)',4:'var(--c4)',5:'var(--c5)'};
const COST_NAME = {1:'一费',2:'二费',3:'三费',4:'四费',5:'五费'};
const WEIGHT = {1:10, 2:11, 3:13, 4:16, 5:19};

const IT_SHORT = {
  '石像鬼石板甲':'石','狂徒铠甲':'狂','振奋盔甲':'振','荆棘之甲':'反','龙爪':'龙','肉装':'肉',
  '圣盾使的誓约':'誓','无尽之刃':'无','最后的轻语':'语','强袭者的链枷':'链','鬼索的狂暴之刃':'羊',
  '海妖之怒':'海','死亡之刃':'死','饮血剑':'饮','夜之锋刃':'夜','斯特拉克的挑战护手':'斯',
  '红霸符':'红','蓝霸符':'蓝','青龙刀':'青','珠光护手':'珠','灭世者的死亡之帽':'帽','虚空之杖':'虚',
  '莫雷洛秘典':'莫','大天使之杖':'天','海克斯科技枪刃':'枪','神谕纹章':'纹','窃贼手套':'窃',
  '正义之手':'正','翡翠配对':'翡','翡翠配对 → 厄斐琉斯':'翡','适应性头盔':'适','羊刀':'羊',
  '法系':'法','法系输出':'法','物理装':'物','物理 / 攻速':'物','按牌面补':'补','来谁上谁':'随',
  '纯挂件':'—','种子位':'种','肉装 / 阿尔法印记':'印','功能装 / 种子位':'种'
};

/* S18 官方装备真实图标（cdragon/tft zh_cn → hexcore png，2026-11-10 逐条校验可用；翡翠配对为神器无官方图标，走文字兜底） */
const ITEM_IMG = {
  '死亡之刃':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_deathblade.png',
  '无尽之刃':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_infinityedge.png',
  '饮血剑':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_bloodthirster.png',
  '夜之锋刃':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_guardianangel.png',
  '斯特拉克的挑战护手':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_steraksgage.png',
  '鬼索的狂暴之刃':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_guinsoosrageblade.png',
  '海妖之怒':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_krakenslayer.png',
  '最后的轻语':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_lastwhisper.png',
  '红霸符':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_rapidfirecannon.png',
  '海克斯科技枪刃':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_hextechgunblade.png',
  '虚空之杖':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_voidstaff.png',
  '大天使之杖':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_archangelsstaff.png',
  '灭世者的死亡之帽':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_rabadonsdeathcap.png',
  '莫雷洛秘典':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_morellonomicon.png',
  '珠光护手':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_jeweledgauntlet.png',
  '石像鬼石板甲':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_gargoylestoneplate.png',
  '圣盾使的誓约':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_frozenheart.png',
  '棘刺背心':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_bramblevest.png',
  '巨龙之爪':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_dragonsclaw.png',
  '狂徒铠甲':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_warmogsarmor.png',
  '振奋盔甲':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_spiritvisagerr.png',
  '日炎斗篷':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_redbuff.png',
  '泰坦的坚决':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_titansresolve.png',
  '适应性头盔':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_adaptivehelm.png',
  '冕卫':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_crownguard.png',
  '朔极之矛':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_spearofshojin.png',
  '蓝霸符':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_bluebuff.png',
  '正义之手':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_unstableconcoction.png',
  '窃贼手套':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_thiefsgloves.png',
  '强袭者的链枷':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_powergauntlet.png',
  '裁决使纹章':'https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/traits/spatula/set14/tft14_emblem_executioner.png',
  '迅捷射手纹章':'https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/traits/spatula/set14/tft14_emblem_rapidfire.png',
  '斗士纹章':'https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/traits/spatula/set14/tft14_emblem_bruiser.png',
  '黑荆棘纹章':'https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/traits/spatula/set18/tft18_emblem_blackthorn.png',
  '灵魂莲华纹章':'https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/traits/spatula/set18/tft18_emblem_blossom.png',
  '神谕纹章':'https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/traits/spatula/set18/tft18_emblem_invoker.png',
  '狂战士纹章':'https://raw.communitydragon.org/latest/game/assets/maps/particles/tft/item_icons/traits/spatula/set17/tft17_emblem_marauder.png',
  '暴风大剑':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_bfsword.png',
  '无用大棒':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_needlesslylargerod.png',
  '反曲之弓':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_recurvebow.png',
  '女神之泪':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_tearofthegoddess.png',
  '锁子甲':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_chainvest.png',
  '负极斗篷':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_negatroncloak.png',
  '巨人腰带':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_giantsbelt.png',
  '拳套':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_sparringgloves.png',
  '金铲铲':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_spatula.png',
  '金锅锅':'https://raw.communitydragon.org/latest/game/assets/maps/tft/icons/items/hexcore/tft_item_fryingpan.png',
};

/* 装备图标渲染：有官方图用真图，没有用文字兜底（自包含，两个脚本块都能用） */
function itImgHTML(n){
  const AL = {'青龙刀':'朔极之矛','龙爪':'巨龙之爪','荆棘之甲':'棘刺背心','羊刀':'鬼索的狂暴之刃','大帽':'灭世者的死亡之帽'};
  const c = AL[n] || n;
  const u = ITEM_IMG[c] || ITEM_IMG[n];
  if(u) return '<img class="itimg" src="'+u+'" alt="'+c+'" loading="lazy" draggable="false">';
  return IT_SHORT[c] || (BASE[c] ? BASE[c].s : c[0]);
}

/* S18 全量官方棋子头像（CommunityDragon tileIcon，2026-11-09 验证 74/74 可用） */
const TFT_ICON = {
  '魔沼蛙':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_gromp/tft18_gromp_square.png',
  '暗影狼':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_murkwolf/tft18_murkwolf_square.png',
  '苍蓝哨戒':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_sentry/tft18_sentry_square.png',
  '绯红树怪':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_cinderling/tft18_cinderling_square.png',
  '峡谷迅捷蟹':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_scuttlecrab/tft18_scuttlecrab_square.png',
  '远古石甲虫':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_krug/tft18_krug_square.png',
  '苍蓝雕纹魔像':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_sentinel/tft18_sentinel_square.png',
  '绯红印记树怪':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_brambleback/tft18_brambleback_square.png',
  '霞':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_xayah/tft18_xayah_square.png',
  '奥恩':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_ornn/tft18_ornn_square.png',
  '奈德丽':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_nidalee/tft18_nidalee_square.png',
  '赫卡里姆':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_hecarim/tft18_hecarim_square.png',
  '伊泽瑞尔':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_ezreal/tft18_ezreal_square.png',
  '阿兹尔':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_azir/tft18_azir_square.png',
  '雷克塞':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_reksai/tft18_reksai_square.png',
  '维迦':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_veigar/tft18_veigar_square.png',
  '茂凯':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_maokai/tft18_maokai_square.png',
  '墨菲特':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_malphite/tft18_malphite_square.png',
  '约里克':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_yorick/tft18_yorick_square.png',
  '芸阿娜':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_yunara/tft18_yunara_square.png',
  '瑟提':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_sett/tft18_sett_square.png',
  '阿狸':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_ahri/tft18_ahri_square.png',
  '艾希':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_ashe/tft18_ashe_square.png',
  '伊莉丝':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_elise/tft18_elise_square.png',
  '凯特琳':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_caitlyn/tft18_caitlyn_square.png',
  '卡西奥佩娅':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_cassiopeia/tft18_cassiopeia_square.png',
  '莫甘娜':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_morgana/tft18_morgana_square.png',
  '洛':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_rakan/tft18_rakan_square.png',
  '莉莉娅':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_lillia/tft18_lillia_square.png',
  '可酷伯':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_kobuko/tft18_kobuko_square.png',
  '提莫':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_teemo/tft18_teemo_square.png',
  '拉莫斯':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_rammus/tft18_rammus_square.png',
  '纳尔':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_gnar/tft18_gnar_square.png',
  '崔丝塔娜':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_tristana/tft18_tristana_square.png',
  '希维尔':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_sivir/tft18_sivir_square.png',
  '蔚':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_vi/tft18_vi_square.png',
  '阿卡丽':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_akali/tft18_akali_square.png',
  '韦鲁斯':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_varus/tft18_varus_square.png',
  '阿木木':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_amumu/tft18_amumu_square.png',
  '凯南':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_kennen/tft18_kennen_square.png',
  '厄斐琉斯':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_aphelios/tft18_aphelios_square.png',
  '黛安娜':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_diana/tft18_diana_square.png',
  '拉露恩':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_alune/hud/tft18_alune_square.png',
  '蕾欧娜':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_leona/tft18_leona_square.png',
  '凯尔':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_kayle/tft18_kayle_square.png',
  '瑟庄妮':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_sejuani/tft18_sejuani_square.png',
  '卡兹克':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_khazix/tft18_khazix_square.png',
  '雷恩加尔':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_rengar/tft18_rengar_square.png',
  '克格莫':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_kogmaw/tft18_kogmaw_square.png',
  '婕拉':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_zyra/tft18_zyra_square.png',
  '费德提克':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_fiddlesticks/tft18_fiddlesticks_square.png',
  '索拉卡':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_soraka/tft18_soraka_square.png',
  '塔里克':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_taric/tft18_taric_square.png',
  '艾翁':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_ivern/hud/tft18_ivern_square.png',
  '拉克丝':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_lux/tft18_lux_square.png',
  '阿利斯塔':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_alistar/tft18_alistar_square.png',
  '德莱文':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_draven/tft18_draven_square.png',
  '远古巨龙':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_elderdragon/hud/tft18_elderdragon_square.png',
  '卡尔玛':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_karma/tft18_karma_square.png',
  '乐芙兰':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_leblanc/tft18_leblanc_square.png',
  '易':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_masteryi/tft18_masteryi_square.png',
  '慎':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_shen/tft18_shen_square.png',
  '沃里克':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_warwick/tft18_warwick_square.png',
  '卡蜜尔':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_camille/tft18_camille_square.png',
  '拉克丝 (黑荆棘)':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_lux/tft18_lux_blackthorn_square.png',
  '拉克丝 (灵魂莲华)':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_lux/tft18_lux_blossom_square.png',
  '拉克丝 (魔女)':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_lux/tft18_lux_coven_square.png',
  '拉克丝 (永恒之森)':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_lux/tft18_lux_elderwood_square.png',
  '拉克丝 (花仙子)':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_lux/tft18_lux_fae_square.png',
  '拉克丝 (地狱火)':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_lux/tft18_lux_inferno_square.png',
  '拉克丝 (月蚀骑士)':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_lux/tft18_lux_moonbeam_square.png',
  '拉克丝 (野兽之灵)':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_lux/tft18_lux_primal_square.png',
  '拉克丝 (日蚀骑士)':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_lux/tft18_lux_sunbeam_square.png',
  '深红锋喙鸟':'https://raw.communitydragon.org/latest/game/assets/characters/tft18_raptor/tft18_crimsonraptor_teamplanner_splash.png'
};

/* 图标：优先用官方 TFT 棋子头像（线上加载，含野怪），加载失败降级成字牌 */
function imgHTML(u, cls){
  const icon = TFT_ICON[u.n];
  const ph = `<div class="ph" style="border-color:${COST_COLOR[u.c]}${icon?'':';display:flex'}">${u.n[0]}</div>`;
  if(!icon) return ph;
  return `<img src="${icon}" alt="${u.n}" class="${cls||''}" loading="lazy" decoding="async"
    onerror="this.style.display='none';var p=this.nextElementSibling;if(p)p.style.display='flex';"><div class="ph" style="border-color:${COST_COLOR[u.c]};display:none">${u.n[0]}</div>`;
}
const keyOf = u => u.n;

/* ============================================================
   英雄池（S18 全量官方单位，标注收录进哪些阵容）
   ============================================================ */
const POOL = [];
const poolMap = new Map();
ALL18.forEach(u=>{
  if(poolMap.has(u.n)) return;
  const p = {key:u.n, n:u.n, id:u.id, c:u.c, traits:new Set(u.t), in:[]};
  poolMap.set(u.n, p); POOL.push(p);
});
COMPS.forEach(c=>{
  c.units.forEach(u=>{
    if(u.syn) return;
    const p = poolMap.get(u.n);
    if(p && !p.in.includes(c.id)) p.in.push(c.id);
  });
});
POOL.sort((a,b)=> a.c - b.c || a.n.localeCompare(b.n,'zh'));

/* ============================================================
   开局引导
   ============================================================ */
const hand = new Set();

function scoreComp(c, h){
  const real = c.units.filter(u=>!u.syn);
  const hits = real.filter(u=> h.has(keyOf(u)));
  if(!hits.length) return null;

  let raw = 0;
  hits.forEach(u=> raw += (WEIGHT[u.c] || 10));

  const carry = c.units.find(u=>u.carry);
  const carryHit = !!(carry && h.has(keyOf(carry)));
  if(carryHit) raw += 42;

  const traitHits = [];
  c.traits.forEach(([name, need])=>{
    const n = hits.filter(u=> u.t.includes(name)).length;
    if(n >= 2){
      traitHits.push([name, n, need]);
      if(n >= need - 1) raw += 8 + n * 2;
    }
  });

  const cov = hits.length / Math.max(1, real.length);
  raw += cov * 48;
  raw -= (real.length - hits.length) * 1.5;

  return {c, hits, carryHit, cov, traitHits, raw};
}

function verdictOf(s){
  if(s.carryHit && s.cov >= 0.5) return {k:'hi', t:'强推'};
  if(s.carryHit || s.cov >= 0.42) return {k:'mid', t:'可走'};
  if(s.cov >= 0.25) return {k:'low', t:'备选'};
  return {k:'low', t:'勉强'};
}
function pctOf(s){
  const real = s.c.units.filter(u=>!u.syn);
  const full = real.reduce((a,u)=> a + (WEIGHT[u.c]||10), 0) + 42 + 48 + 40;
  return Math.max(6, Math.min(99, Math.round(s.raw / full * 100)));
}
function flowBrief(c){
  const t = c.flow.replace(/<[^>]+>/g,'');
  const i = t.indexOf('。');
  return i > 0 ? t.slice(0, i+1) : t.slice(0, 46) + '…';
}

function renderHand(){
  const box = $('handBox');
  if(!hand.size){
    box.innerHTML = `<div class="empty">还没选牌。从下面点几个你手上真有的英雄 —— 三个就够我判断方向了。</div>`;
    return;
  }
  box.innerHTML = [...hand].map(k=>{
    const p = poolMap.get(k);
    if(!p) return '';
    return `<div class="hchip" data-k="${k}" title="点一下移除 ${p.n}">
      ${imgHTML({n:p.n, id:p.id, c:p.c})}
      <div class="hn">${p.n}</div><span class="x">×</span>
    </div>`;
  }).join('');
}

/* ---------- 截屏 / 拍照 / 本地文件 识别棋子（云端多模态 LLM） ---------- */
const TT = k => (window.tftT ? window.tftT(k) : k);
const snapBtns = () => document.querySelectorAll('.snaprow button');
$('btnSnapShot').addEventListener('click', ()=>{
  openPop(`<h3>${TT('snap_shot_t')}</h3>
    <div class="snapguide">
      1. ${TT('snap_shot_1')}<br>
      2. ${TT('snap_shot_2')}<br>
      3. ${TT('snap_shot_3')}
    </div>
    <button class="authbtn" id="snapGoGal" type="button" style="margin-top:14px">${TT('snap_shot_go')}</button>`);
  document.getElementById('snapGoGal').addEventListener('click', ()=>{
    mask.classList.remove('on');
    $('snapGal').click();
  });
});
$('btnSnapFile').addEventListener('click', ()=>$('snapGal').click());
$('btnSnapCam').addEventListener('click', ()=>$('snapCam').click());

/* 对照表：把全部棋子头像+名字拼成一张图，供 AI 视觉比对（构建一次，整个会话复用） */
let _refSheet = null, _refSheetBusy = null;
function buildRefSheet(){
  if(_refSheet !== null) return Promise.resolve(_refSheet);
  if(_refSheetBusy) return _refSheetBusy;
  _refSheetBusy = new Promise(resolve=>{
    const list = (typeof ALL18 !== 'undefined' ? ALL18 : []).filter(u=>TFT_ICON[u.n]);
    if(!list.length){ _refSheet = null; return resolve(null); }
    const COLS=6, W=124, IMG=96, H=134, rows=Math.ceil(list.length/COLS);
    const cv = document.createElement('canvas');
    cv.width = COLS*W+16; cv.height = rows*H+16;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0,0,cv.width,cv.height);
    let left = list.length;
    const done = ()=>{
      try{ _refSheet = cv.toDataURL('image/jpeg', 0.85); }
      catch(e){ console.warn('refsheet tainted', e); _refSheet = null; }
      resolve(_refSheet);
    };
    list.forEach((u,i)=>{
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = ()=>{
        const x = 8+(i%COLS)*W, y = 8+Math.floor(i/COLS)*H;
        try{ ctx.drawImage(img, x+(W-IMG)/2, y, IMG, IMG); }catch(e){}
        ctx.fillStyle = '#111'; ctx.font = 'bold 17px "Microsoft YaHei","PingFang SC",sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(u.n, x+W/2, y+IMG+26);
        if(--left === 0) done();
      };
      img.onerror = ()=>{ if(--left === 0) done(); };
      img.src = TFT_ICON[u.n];
    });
  });
  return _refSheetBusy;
}

function snapFileToDataURL(file){
  return new Promise((res, rej)=>{
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = ()=>{
      try{
        const MAX = 1152;
        const s = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
        const cv = document.createElement('canvas');
        cv.width = Math.round(img.naturalWidth * s);
        cv.height = Math.round(img.naturalHeight * s);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url);
        res(cv.toDataURL('image/jpeg', 0.82));
      }catch(e){ rej(e); }
    };
    img.onerror = ()=> { URL.revokeObjectURL(url); rej(new Error(TT('snap_badimg'))); };
    img.src = url;
  });
}

let snapBusy = false;

/* ============================================================
   第一路识别：本地感知哈希滑窗匹配（离线/免登录/毫秒级）
   原理：把截图缩放后按多尺度滑窗切块，每块算 aHash+dHash，
         与 hashlib.js 的 141 条指纹（游戏内脸图+头像）算汉明距离，
         命中次数多的棋子名作为结果。识别不出再走云端 LLM 兜底。
   ============================================================ */
function loadHashLib(){
  const lib = window.TFT_HASHLIB || [];
  return lib.map(x=>({ n:x.n, t:x.t, a:x.h[0], d:x.h[1] }));
}
function hammingHex(h1, h2){
  let dist = 0;
  for(let i = 0; i < h1.length; i++){
    let v = (h1.charCodeAt(i) ^ h2.charCodeAt(i)) & 15;
    while(v){ dist += v & 1; v >>= 1; }
  }
  return dist;
}
async function localRecognize(file){
  const lib = loadHashLib();
  if(!lib.length || !file) return { names: [], votes: {} };
  const img = await new Promise((res, rej)=>{
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = ()=>{ URL.revokeObjectURL(url); res(im); };
    im.onerror = ()=>{ URL.revokeObjectURL(url); rej(new Error('图片读取失败')); };
    im.src = url;
  });
  const MAX = 1280;
  const sc = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(img.naturalWidth * sc));
  cv.height = Math.max(1, Math.round(img.naturalHeight * sc));
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, cv.width, cv.height);
  /* 预计算全图灰度（一次 getImageData，后续滑窗纯内存采样，避免几千次 drawImage） */
  const raw = ctx.getImageData(0, 0, cv.width, cv.height).data;
  const GW = cv.width;
  const gray = new Float32Array(GW * cv.height);
  for(let i = 0, j = 0; i < gray.length; i++, j += 4)
    gray[i] = raw[j] * 0.299 + raw[j+1] * 0.587 + raw[j+2] * 0.114;
  /* 每块裁掉六边形边框与底部名字条：左右各 8%，上 6%，下 20% */
  const CL = .08, CR = .08, CT = .06, CB = .18;
  function blockAHash(bx, by, bs){
    const x0 = bx + bs*CL, y0 = by + bs*CT, bw = bs*(1-CL-CR), bh = bs*(1-CT-CB);
    const g = new Float32Array(256);
    for(let ty = 0; ty < 16; ty++){
      const sy = Math.min(cv.height-1, Math.round(y0 + ty/15*bh));
      for(let tx = 0; tx < 16; tx++)
        g[ty*16+tx] = gray[sy*GW + Math.min(GW-1, Math.round(x0 + tx/15*bw))];
    }
    const mean = g.reduce((a,b)=>a+b, 0) / 256;
    let hex = '';
    for(let i = 0; i < 256; i += 4){
      let v = 0;
      for(let j = 0; j < 4; j++) v = (v<<1) | (g[i+j] > mean ? 1 : 0);
      hex += v.toString(16);
    }
    return hex;
  }
  function blockDHash(bx, by, bs){
    const x0 = bx + bs*CL, y0 = by + bs*CT, bw = bs*(1-CL-CR), bh = bs*(1-CT-CB);
    const g = new Float32Array(72);
    for(let ty = 0; ty < 8; ty++){
      const sy = Math.min(cv.height-1, Math.round(y0 + ty/7*bh));
      for(let tx = 0; tx < 9; tx++)
        g[ty*9+tx] = gray[sy*GW + Math.min(GW-1, Math.round(x0 + tx/8*bw))];
    }
    let hex = '';
    for(let i = 0; i < 64; i += 4){
      let v = 0;
      for(let j = 0; j < 4; j++){
        const idx = i+j, y = Math.floor(idx/8), x = idx%8;
        v = (v<<1) | (g[y*9+x] > g[y*9+x+1] ? 1 : 0);
      }
      hex += v.toString(16);
    }
    return hex;
  }
  const votes = {};
  const A_MAX = 48, D_MAX = 22;   /* 汉明距离阈值：aHash 256bit / dHash 64bit */
  for(const s of [44, 60, 80, 104, 132, 164]){
    const step = Math.max(8, Math.round(s/2));
    for(let y = 0; y + s <= cv.height; y += step){
      for(let x = 0; x + s <= cv.width; x += step){
        const ah = blockAHash(x, y, s);
        const dh = blockDHash(x, y, s);
        let best = null;
        for(const ref of lib){
          const da = hammingHex(ah, ref.a);
          if(da > A_MAX) continue;
          const dd = hammingHex(dh, ref.d);
          if(dd > D_MAX) continue;
          const score = da/A_MAX + dd/D_MAX;
          if(!best || score < best.score) best = { n: ref.n, score };
        }
        if(best){
          const v = votes[best.n] || (votes[best.n] = { cnt:0, best: 9 });
          v.cnt++; if(best.score < v.best) v.best = best.score;
        }
      }
    }
  }
  const names = Object.entries(votes)
    .filter(([,v]) => v.cnt >= 2 && v.best < 1.0)
    .sort((a,b) => b[1].cnt - a[1].cnt)
    .slice(0, 8).map(([n]) => n);
  return { names, votes };
}

async function recognizeSnap(file){
  if(snapBusy || !file) return;
  snapBusy = true;
  snapBtns().forEach(b=> b.disabled = true);
  toast(TT('snap_reading'), TT('snap_reading_sub'));
  try{
    const dataURL = await snapFileToDataURL(file);
    let added = [], missed = [];
    /* 第一路：本地感知哈希（免登录、不花钱）；命中≥2 个才直接采信 */
    let local = null;
    try{ local = await localRecognize(file); }catch(e){ console.warn('local recog fail', e); }
    if(local && local.names.length >= 2){
      local.names.forEach(nm=>{
        const p = poolMap.get(nm);
        if(p && !hand.has(p.key)){ hand.add(p.key); added.push(p.n); }
        else if(p) added.push(p.n);   /* 已在手牌也计入提示 */
      });
      if(added.length){ renderHand(); renderPool(); renderAdvice(); }
      toast(TT('snap_done') + '（本地识别）', added.slice(0,8).join('、') || '这些已在手牌里');
      return;
    }
    /* 第二路：云端多模态 LLM 兜底（原逻辑） */
    if(!(window.Auth && Auth.cloudReady)) throw new Error(TT('snap_needlogin'));
    const cloud = await Auth.cloudReady();
    const names = POOL.map(p=>p.n).join('、');
    const prompt = TT('snap_prompt').replace('{names}', names);
    /* 关键：附上棋子对照表，让模型做头像视觉比对（通用模型没见过 S18 立绘，光发截图基本靠猜） */
    let ref = null;
    try{ ref = await buildRefSheet(); }catch(e){ console.warn('refsheet fail', e); }
    const content = [{ type:'text', text: prompt }];
    if(ref) content.push({ type:'image_url', image_url:{ url: ref } });
    content.push({ type:'image_url', image_url:{ url: dataURL } });
    const stream = await cloud.llm.chat.completions.createStreaming({
      model: 'glm-5.3-flash',
      temperature: 0,
      max_tokens: 2000,
      messages: [
        { role:'system', content: TT('snap_sys') },
        { role:'user', content }
      ]
    });
    let acc = '';
    for await (const ch of stream){
      const d = ch && ch.choices && ch.choices[0] && ch.choices[0].delta;
      if(d && typeof d.content === 'string') acc += d.content;
    }
    const m = acc.match(/\[[\s\S]*?\]/);
    if(!m) throw new Error(TT('snap_nofind'));
    let arr;
    try { arr = JSON.parse(m[0]); } catch(e){ throw new Error(TT('snap_nofind')); }
    (Array.isArray(arr) ? arr : []).forEach(n=>{
      if(typeof n !== 'string' || !n.trim()) return;
      const nm = n.trim();
      const p = poolMap.get(nm) || POOL.find(q=> nm.indexOf(q.n) > -1 || q.n.indexOf(nm) > -1);
      if(p){ if(!hand.has(p.key)){ hand.add(p.key); added.push(p.n); } }
      else missed.push(nm);
    });
    if(added.length){ renderHand(); renderPool(); renderAdvice(); }
    toast(added.length ? TT('snap_done') + ' ' + added.length : TT('snap_none'),
      added.slice(0,8).join('、') + (missed.length ? TT('snap_missed') + missed.slice(0,4).join('、') : ''));
  }catch(e){
    console.warn('snap recognize failed', e);
    toast(TT('snap_fail'), (e && e.message) || '');
  }finally{
    snapBusy = false;
    snapBtns().forEach(b=> b.disabled = false);
    $('snapGal').value = ''; $('snapCam').value = '';
  }
}
$('snapGal').addEventListener('change', e=> recognizeSnap(e.target.files && e.target.files[0]));
$('snapCam').addEventListener('change', e=> recognizeSnap(e.target.files && e.target.files[0]));

/* 英雄池：DOM 只构建一次（性能优化），后续只更新选中态 */
function initPool(){
  const groups = [1,2,3,4,5].map(c=>({c, items:POOL.filter(p=>p.c===c)})).filter(g=>g.items.length);
  $('poolBox').innerHTML = groups.map(g=>`
    <div class="poolgroup">
      <div class="gl"><i style="background:${COST_COLOR[g.c]}"></i>${COST_NAME[g.c]} · ${g.items.length} 个</div>
      <div class="poolgrid">${g.items.map(p=>`
        <div class="pchip ${hand.has(p.key)?'picked':''} ${p.in.length?'':'nowork'}" data-k="${p.key}" title="${p.n}｜${COST_NAME[p.c]}｜${[...p.traits].join('·')}${p.in.length?'':(p.n.indexOf('拉克丝')===0?'｜自然之力形态：开局/强化符文点哪个羁绊就变成哪个形态，不固定进某套阵容':'｜暂无成型阵容，作打工牌')}">
          ${imgHTML({n:p.n, id:p.id, c:p.c})}
          <div class="pn">${p.n}</div>
        </div>`).join('')}
      </div>
    </div>`).join('');
}
function renderPool(){
  $('poolBox').querySelectorAll('.pchip').forEach(el=>{
    el.classList.toggle('picked', hand.has(el.dataset.k));
  });
}

function renderAdvice(){
  const list = COMPS.map(c=> scoreComp(c, hand)).filter(Boolean).sort((a,b)=> b.raw - a.raw);
  const box = $('advList');

  if(!hand.size){
    box.innerHTML = `<div class="alert warn"><span>👋</span><div>
      <b>先告诉我你手上有什么</b>
      <div class="txt">点左边英雄池里的英雄，加进「我的手牌」。选 1 个我只能猜，选 3 个以上基本就能定方向了。</div>
      </div></div>`;
    $('advCount').textContent = '';
    $('advHint').innerHTML = '这个模式不猜阵容，只看你实际拿到的牌。<b style="color:var(--dim)">我按「主 C 是否在手 → 羁绊骨架是否成形 → 还差几个人」三步打分</b>，不是随便推一套热度高的给你。';
    return;
  }

  if(!list.length){
    const works = [...hand].filter(k=> poolMap.get(k)?.in.length);
    box.innerHTML = `<div class="alert ${works.length?'warn':'bad'}"><span>🤔</span><div>
      <b>${works.length?'手牌里还没有成型阵容的核心牌':'这几个牌凑不出成型阵容'}</b>
      <div class="txt">${works.length?'你选的牌在当前 11 套里都挂不上。先用它们打工过渡，等 3-2 之后牌面清晰了再来选一次。':'这不代表打不了——先用它们打工过渡，等 3-2 之后牌面清晰了再来选一次。'}</div>
      </div></div>`;
    $('advCount').textContent = '0 条匹配';
    $('advHint').innerHTML = '提示：优先选<b style="color:var(--dim)">费用高的、或者成对出现的同羁绊牌</b>，那才代表方向。';
    return;
  }

  const top = list.slice(0, 3);
  $('advCount').textContent = `${list.length} 套对得上`;
  let hintHtml = `打分口径：<b style="color:var(--dim)">主 C 命中（+42）→ 命中牌费用（+10~19/张）→ 同羁绊两人以上（+8~18/条）→ 覆盖率（+48 封顶）→ 缺口扣分</b>。选中的这套点下面的按钮，可以直接把缺的位置一次性标出来。`;
  const nowork = [...hand].filter(k=> !(poolMap.get(k)?.in.length)).length;
  if(nowork) hintHtml += `<br><b style="color:var(--gold)">有 ${nowork} 张是打工牌</b>（不属于任何成型阵容），不计入匹配。真正定方向的是其余几张。`;
  $('advHint').innerHTML = hintHtml;

  box.innerHTML = top.map((s, i)=>{
    const c = s.c, v = verdictOf(s), pct = pctOf(s);
    const real = c.units.filter(u=>!u.syn);
    const missing = real.filter(u=> !hand.has(keyOf(u)));
    const carry = c.units.find(u=>u.carry);

    let why = '';
    if(s.carryHit) why += `主 C <b>${carry.n}</b> 已经在手，整套的输出核心就位。`;
    else why += `主 C <b>${carry.n}</b> 还没拿到，这是这套最大的缺口。`;
    if(s.traitHits.length){
      why += `<span class="line"><span class="lbl">羁绊</span>手上的牌已经点了 ${s.traitHits.map(([n,h,nd])=>`<b>${n} ${h}/${nd}</b>`).join('、')}，骨架对得上。</span>`;
    }
    why += `<span class="line miss"><span class="lbl">还差</span>${missing.length} 个：${missing.slice(0,4).map(u=>`${u.n}<span style="color:var(--faint)">(${u.c})</span>`).join('、')}${missing.length>4?` 等 ${missing.length} 张`:''}</span>`;
    why += `<span class="line"><span class="lbl">下一步</span>${flowBrief(c)}</span>`;

    return `<div class="adv ${i===0?'top':''}">
      <div class="rank">${i===0?'最推荐':'备选 '+(i+1)}</div>
      <div class="advhead">
        ${imgHTML(real.find(u=>u.carry) || real[0])}
        <div class="t">
          <b>${c.name}</b>
          <span>${c.style} · ${real.length} 人口${c.avg?' · 平均 '+c.avg.toFixed(2)+' 名':''}</span>
        </div>
        <span class="verdict ${v.k}">${v.t}</span>
      </div>
      <div class="meter"><i style="width:${pct}%"></i></div>
      <div class="advwhy">${why}</div>
      <button class="advbtn" data-comp="${c.id}">就走这套 → 载入棋盘（自动标出还缺谁）</button>
    </div>`;
  }).join('');

  box.querySelectorAll('.advbtn').forEach(el=>{
    el.addEventListener('click', ()=> loadComp(el.dataset.comp));
  });
}

/* 从引导页载入某套阵容，并把不在手牌里的棋子全部标成缺失 */
function loadComp(id){
  const idx = COMPS.findIndex(c=>c.id===id);
  if(idx < 0) return;
  cur = idx;
  const c = COMPS[cur];
  const set = new Set();
  if(hand.size){
    c.units.forEach((u,i)=>{ if(!hand.has(keyOf(u))) set.add(i); });
  }
  missed[c.id] = set;
  segTab('lib');
  renderSelector(); renderAll();
  lastAction = { compId:c.id, auto:true, count:set.size };
  renderSay();
  toast(`已载入「${c.name}」`, set.size ? `把不在你手上的 ${set.size} 个位置标成缺了` : '');
  window.scrollTo({top:0, behavior:'smooth'});
}

/* ============================================================
   阵容库
   ============================================================ */
let cur = 0;
let missed = {};
let stars = {};            /* stars[compId][unitIdx] = 0~3，未设置按目标星级算 */
let lastAction = null;
COMPS.forEach(c=> missed[c.id] = new Set());

/* ===== 星级 ===== */
/* 一张 1 星=1 张、2 星=3 张、3 星=9 张 */
const CARD_COUNT = {0:0, 1:1, 2:3, 3:9};
/* 目标星级：4/5 费只到 2 星；主 C 追 3 星；1-2 费追 3 星；其余 2 星 */
function targetStar(u){
  if(u.c >= 4) return 2;
  if(u.carry) return 3;
  return u.c <= 2 ? 3 : 2;
}
function starOf(c, i){
  const m = stars[c.id];
  if(m && typeof m[i] === 'number') return m[i];
  return 0;                     /* 默认 0 颗：我们不知道你手上实际有几张，一颗一颗点上去 */
}
function setStar(c, i, n){
  if(!stars[c.id]) stars[c.id] = {};
  stars[c.id][i] = n;
  if(!missed[c.id]) missed[c.id] = new Set();
  if(n === 0) missed[c.id].add(i); else missed[c.id].delete(i);
}
/* 整套阵容的成型情况：只统计你已经点过星的位置 */
function compProgress(c){
  let done = 0, total = 0, marked = 0, cards = 0;
  c.units.forEach((u,i)=>{
    if(u.syn) return;              /* 羁绊假人不算 */
    total++;
    const t = targetStar(u), s = starOf(c, i);
    if(s > 0) marked++;
    if(s >= t) done++;
    if(s > 0 && s < t) cards += CARD_COUNT[t] - CARD_COUNT[s];
  });
  return { done, total, marked, cards };
}

/* ===== 阵容强度榜（分段） ===== */
/* 段位吃鸡率列标题跟随所选段位；i18n apply（auth 门禁建完也会调）会覆盖 data-i18n 文本，用 MutationObserver 兜底改回 */
function statSegHeader(){
  const S = window.TFT_STATS;
  const rn0 = S ? ((S.ranks.find(x=>x.k===statRank)||{}).name || '') : '';
  const thWin = document.querySelector('#statTable th[data-i18n="th_win"]');
  if (!thWin) return;
  const want = rn0 ? rn0 + '·' + TT('th_win') : TT('th_win');
  if (thWin.textContent !== want) thWin.textContent = want;
  if (!statSegHeader._mo) {
    statSegHeader._mo = new MutationObserver(() => statSegHeader());
    statSegHeader._mo.observe(thWin, {childList:true, characterData:true, subtree:true});
  }
}
document.addEventListener('DOMContentLoaded', statSegHeader);
document.addEventListener('tftlangchange', statSegHeader);
const RANK_ORDER = ['plat','emerald','dia','master','grand','challenger'];
let statRank = (localStorage.getItem('tft_statrank') || 'plat');
if (!RANK_ORDER.includes(statRank)) statRank = 'plat';
let statReg = 'all';

function statGroup(compId){
  const S = window.TFT_STATS;
  if (!S || !S.map) return null;
  let gid = S.map[compId];
  if (gid === undefined || gid === null) {
    /* 直接同名匹配：新阵容 id 与 stats 组 id 一致 */
    gid = S.groups.some(x => x.id === compId) ? compId : null;
  }
  if (!gid) return null;
  return S.groups.find(x => x.id === gid) || null;
}
function compOfGroup(gid){
  const S = window.TFT_STATS;
  if (!S || !S.map) return -1;
  const id = Object.keys(S.map).find(k => S.map[k] === gid);
  return id ? COMPS.findIndex(c => c.id === id) : -1;
}

function escT(s){ return String(s==null?'':s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

function renderRankBar(){
  const S = window.TFT_STATS;
  if (!S || !$('rankBar')) return;
  const K = window.TFT_LEADER;
  $('rankBar').innerHTML = S.ranks.map(r =>
    `<button data-r="${r.k}" class="${r.k===statRank?'on':''}">${r.name}</button>`).join('')
    + `<button data-r="challenger" class="kingbtn ${statRank==='challenger'?'on':''}">最强王者${K?`<i>${K.kept} 名</i>`:''}</button>`;
}

/* 段位条与王者榜互斥显示 */
function syncStatsView(){
  const isKing = statRank === 'challenger';
  const w = $('statWrap'), k = $('kingPanel');
  if (w) w.style.display = isKing ? 'none' : '';
  if (k) k.style.display = isKing ? 'block' : 'none';
  if (isKing) renderKing();
}

/* ===== 最强王者实时胜点榜 ===== */
let kingReg = 'all';
function renderKing(){
  const K = window.TFT_LEADER;
  if (!K || !$('kingBody')) return;
  const tabs = [{k:'all', name:'全部', c:K.kept}].concat(K.regions.slice(0,8));
  if ($('kingRegTabs')) $('kingRegTabs').innerHTML = tabs.map(t=>
    `<button data-k="${t.k}" class="${t.k===kingReg?'on':''}">${t.name}<i style="font-style:normal;opacity:.58;margin-left:4px;font-size:9.5px">${t.c}</i></button>`).join('');
  const list = (kingReg==='all' ? K.entries : K.entries.filter(e=>e.reg===kingReg)).slice(0,120);
  $('kingBody').innerHTML = list.map(e=>{
    const rn = K.regions.find(x=>x.k===e.reg);
    return `<tr>
      <td class="knum">${e.r}</td>
      <td class="kpid"><b>${escT(e.id)}</b><span>#${escT(e.tag)}</span></td>
      <td class="kreg">${rn ? rn.name : e.reg}</td>
      <td class="klp">${e.lp!=null ? e.lp+' LP' : '—'}</td>
      <td class="r knum2">${e.t==null ? '<span class="dash">—</span>' : e.t}</td>
      <td class="r knum2">${e.y==null ? '<span class="dash">—</span>' : e.y}</td>
      <td class="r knum2" title="本版本（Patch 18.7）累计对局数">${e.g!=null ? e.g : '<span class="dash">—</span>'}</td>
      <td><div class="kpu">${(e.u||[]).map(u=>`<img loading="lazy" src="https://ap.tft.tools/img/gg17/face/${u.i}.jpg" alt="${escT(u.n)}" title="${escT(u.n)}" onerror="this.style.visibility='hidden'">`).join('')}</div></td>
    </tr>`;
  }).join('') || '<tr><td colspan="8" style="color:var(--faint);padding:16px 8px">该区域暂无数据</td></tr>';
  $('kingMeta').innerHTML = `实时胜点榜 · 显示前 ${list.length} 名 / 源站共 ${K.total} 名 · 更新于 ${K.updated}（北京时间）· 每 12 小时刷新`;
}

function renderStatTable(){
  if (statRank === 'challenger') return;   /* 王者档显示实时胜点榜，不渲染阵容表 */
  const S = window.TFT_STATS;
  statSegHeader();
  const rows = COMPS.map((c,i)=>{
    const g = statGroup(c.id);
    const d = g ? (g.s[statRank] || null) : null;
    return { c, i, g, d };
  });
  const val = o => o.d ? o.d.place : (o.c.avg || 99);
  const order = rows.slice().sort((a,b)=>val(a)-val(b));
  $('statBody').innerHTML = order.map(({c,i,g,d},r)=>{
    const tier = (g && g.tier) || c.tier;
    const avg   = d ? d.place.toFixed(2) : (c.avg ? c.avg.toFixed(2) : null);
    const top4  = d ? d.top4 : c.top4;
    const win   = d ? d.win : c.win;
    const play  = d ? d.play : null;
    const thin  = d && d.games < 800;
    const wa    = g ? (((g.s.plat || g.s.emerald || {}).win) || null) : null;
    return `
    <tr data-i="${i}">
      <td><span class="rk">${r+1}</span> ${c.name}${thin?'<span class="thinmark" title="样本偏少">*</span>':''}</td>
      <td><span class="tierchip ${tier}">${tier}</span></td>
      <td class="${avg?'':'dash'}">${avg||'—'}</td>
      <td class="${top4?'':'dash'}">${top4?top4.toFixed(1)+'%':'—'}</td>
      <td class="${win?'':'dash'}">${win?win.toFixed(1)+'%':'—'}</td>
      <td class="${wa?'':'dash'}">${wa?wa.toFixed(1)+'%':'—'}</td>
      <td class="col-games ${play?'':'dash'}">${play!=null?play.toFixed(2)+'%':'—'}</td>
    </tr>`}).join('');
  const note = $('statNote');
  if (note && S) {
    const rn = (S.ranks.find(x=>x.k===statRank)||{}).name || '';
    const smp = (S.ranks.find(x=>x.k===statRank)||{}).sample || 0;
    note.textContent = TT('lb_stat_note_live')
      .replace('{rank}', rn).replace('{n}', Math.round(smp/1000) + 'k');
  }
}

/* ===== 外服 Meta 榜 ===== */
function renderRegTabs(){
  const S = window.TFT_STATS;
  if (!S || !$('regTabs')) return;
  const tabs = [{k:'all', name:TT('reg_all')}].concat(S.regions.map(r=>({k:r.k, name:r.name})));
  $('regTabs').innerHTML = tabs.map(t =>
    `<button data-g="${t.k}" class="${t.k===statReg?'on':''}">${t.name}</button>`).join('');
}

function renderRegList(){
  const S = window.TFT_STATS, box = $('regList');
  if (!S || !box) return;
  const rows = [];
  S.groups.forEach(g=>{
    const d = g.s[statRank] || g.s.dia;
    if (!d) return;
    if (statReg === 'all') {
      rows.push({ g, play:d.play, place:d.place, top4:d.top4, win:d.win, games:d.games });
    } else {
      const rg = d.reg && d.reg[statReg];
      if (!rg || !rg[0]) return;
      rows.push({ g, play:rg[0], place:rg[1], top4:d.top4, win:d.win, games:Math.round(d.games * rg[0] / Math.max(0.01, d.play)) });
    }
  });
  const list = rows.filter(x=>x.games >= 300).sort((a,b)=>a.place-b.place).slice(0, 12);
  if (!list.length) { box.innerHTML = `<div class="hint">${TT('fmeta_empty')}</div>`; return; }
  const head = `<div class="reghead"><span style="width:16px"></span><span style="width:26px"></span><span style="flex:1">${TT('th_comp')}</span><span class="rv">${TT('th_play')}</span><span class="rv">${TT('th_avg')}</span><span class="rv col-games">${TT('th_top4')}</span><span class="rv col-games">${TT('th_win')}</span></div>`;
  box.innerHTML = head + list.map((x,n)=>{
    const ci = compOfGroup(x.g.id);
    return `<div class="regrow" data-i="${ci}">
      <span class="rk" style="width:16px; text-align:right">${n+1}</span>
      <span class="tierchip ${x.g.tier}">${x.g.tier}</span>
      <span class="rn">${x.g.name}<span class="rt"> · ${x.g.trait}</span></span>
      <span class="rv">${x.play.toFixed(1)}%</span>
      <span class="rv">${x.place.toFixed(2)}</span>
      <span class="rv col-games">${x.top4.toFixed(0)}%</span>
      <span class="rv col-games">${x.win.toFixed(0)}%</span>
    </div>`;
  }).join('');
}

if ($('rankBar')) {
  $('rankBar').addEventListener('click', e=>{
    const b = e.target.closest('button[data-r]'); if (!b) return;
    statRank = b.dataset.r; localStorage.setItem('tft_statrank', statRank);
    renderRankBar(); syncStatsView(); renderStatTable(); renderRegList();
  });
}
if ($('kingRegTabs')) {
  $('kingRegTabs').addEventListener('click', e=>{
    const b = e.target.closest('button[data-k]'); if (!b) return;
    kingReg = b.dataset.k; renderKing();
  });
}
if ($('regTabs')) {
  $('regTabs').addEventListener('click', e=>{
    const b = e.target.closest('button[data-g]'); if (!b) return;
    statReg = b.dataset.g; renderRegTabs(); renderRegList();
  });
}
if ($('regList')) {
  $('regList').addEventListener('click', e=>{
    const row = e.target.closest('.regrow[data-i]'); if (!row) return;
    const i = +row.dataset.i; if (i < 0) return;
    cur = i; lastAction = null; renderSelector(); renderAll();
    segTab('lib');
    document.getElementById('boardTitle').scrollIntoView({behavior:'smooth', block:'start'});
  });
}
$('statBody').addEventListener('click', e=>{
  const tr = e.target.closest('tr[data-i]');
  if(!tr) return;
  cur = +tr.dataset.i;
  if(!missed[COMPS[cur].id]) missed[COMPS[cur].id] = new Set();
  lastAction = null;
  renderSelector(); renderAll();
  segTab('lib');
  document.getElementById('boardTitle').scrollIntoView({behavior:'smooth', block:'start'});
});
renderRankBar(); syncStatsView(); renderStatTable(); renderRegTabs(); renderRegList();

/* 阵容选择卡：DOM 只构建一次（性能优化，选人时只切 class） */
function initSelector(){
  $('selector').innerHTML = COMPS.map((c,i)=>{    const main = c.units.find(u=>u.carry) || c.units[0];
    return `<div class="selcard ${i===cur?'on':''}" data-i="${i}">
      <span class="bd ${c.tier}">${c.tier}</span>
      ${imgHTML(main,'av')}
      <div class="nm">${c.name}</div>
      <div class="mt">${c.avg ? c.avg.toFixed(2)+' 名' : c.style}</div>
    </div>`;
  }).join('');
}
function renderSelector(){
  $('selector').querySelectorAll('.selcard').forEach(el=>{
    el.classList.toggle('on', +el.dataset.i === cur);
  });
}

function renderBoard(){
  const c = COMPS[cur];
  const ms = missed[c.id] || new Set();
  const idx = c.units.map((u,i)=>({u,i}));
  const front = idx.filter(x=>x.u.row===0);
  const back  = idx.filter(x=>x.u.row===1);

  const slot = ({u,i}) => {
    const isMiss = ms.has(i);
    const tgt = targetStar(u);
    const now = starOf(c, i);
    const items = u.it.map(it=>{
      return `<span class="it ${it.k}" data-item="${it.n}" title="${it.n}｜点开看合成路径">${itImgHTML(it.n)}</span>`;
    }).join('');
    const starHTML = [1,2,3].map(k=>{
      const cls = k <= now ? 'on' : (k <= tgt ? 'tgt' : '');
      return `<i data-s="${k}" class="${cls}">★</i>`;
    }).join('');
    const need = CARD_COUNT[tgt] - CARD_COUNT[now];
    const needHTML = (now > 0 && need > 0) ? `<div class="needtag">还差 ${need} 张</div>` : '';
    const tip = `${u.n} · ${u.r}｜点棋子标记缺牌，点星星标星级（目标 ${'★'.repeat(tgt)}）`;
    return `<div class="slot ${u.carry?'carry':''} ${isMiss?'missed':''} ${now>=3?'ok3':''}" data-i="${i}" data-cost="${u.c}" title="${tip}">
      <div class="avwrap">
        ${u.carry?'<span class="crown">👑</span>':''}
        <div class="hexin">${imgHTML(u)}</div>
        <span class="costtag">${u.c}</span>
      </div>
      <div class="stars" data-i="${i}">${starHTML}</div>
      <div class="uname" data-hero="${u.n}" style="cursor:pointer" title="${u.n}｜点开看羁绊和装备">${u.n}</div>
      <div class="items">${items}</div>
      ${needHTML}
    </div>`;
  };

  const pg = compProgress(c);
  const sumHTML = `<div class="boardsum">
      <span>已标 <b class="${pg.marked>=pg.total?'ok':''}">${pg.marked}/${pg.total}</b> 位</span>
      <span class="dot">·</span>
      <span>${pg.marked === 0
        ? '<span class="hint">点棋子下的 ★ 一颗一颗往上点，标你实际拿到的星级</span>'
        : (pg.cards > 0 ? `还差 <b class="warn">${pg.cards}</b> 张牌` : '已标位置星级达标')}</span>
    </div>`;

  $('board').innerHTML = sumHTML + `
    <div class="zone front"><span class="zlabel">前排</span>${front.map(slot).join('')}</div>
    <div class="zone back"><span class="zlabel">后排</span>${back.map(slot).join('')}</div>`;
}

/* 计算点掉某个棋子前后的羁绊差 */
function traitDiff(c, ms, idx){
  const count = (set)=>{
    const m = {};
    c.units.forEach((u,i)=>{ if(!set.has(i)) u.t.forEach(t=> m[t]=(m[t]||0)+1); });
    return m;
  };
  const after = new Set(ms);
  if(ms.has(idx)) after.delete(idx); else after.add(idx);
  const a = count(ms), b = count(after);
  const diff = [];
  c.traits.forEach(([name, need])=>{
    const before = a[name]||0, now = b[name]||0;
    if(before !== now) diff.push([name, before, now, need]);
  });
  return diff;
}

function toggleMiss(i, el){
  const c = COMPS[cur];
  if(!missed[c.id]) missed[c.id] = new Set();
  const wasMissing = missed[c.id].has(i);
  const diff = traitDiff(c, missed[c.id], i);
  wasMissing ? missed[c.id].delete(i) : missed[c.id].add(i);
  /* 星级联动：恢复时清掉手动星级（回到目标星级）；标缺时星级直接归 0 */
  if(wasMissing){
    if(stars[c.id]) delete stars[c.id][i];
  } else {
    if(!stars[c.id]) stars[c.id] = {};
    stars[c.id][i] = 0;
  }
  lastAction = { compId:c.id, unitIdx:i, removed:wasMissing, diff };
  renderAll();
  const slot = document.querySelector(`.slot[data-i="${i}"]`);
  if(slot){ slot.classList.add('flash'); setTimeout(()=>slot.classList.remove('flash'), 560); }
  const u = c.units[i];
  toast(wasMissing ? `已恢复「${u.n}」` : `标记缺牌：${u.n}`,
        wasMissing ? '羁绊计数已加回来' : (diff.length ? `${diff[0][0]} ${diff[0][1]}→${diff[0][2]}` : '羁绊数量不受影响'));
}

/* ===== 作战助手：对话式反馈 ===== */
function renderSay(){
  const block = $('sayBlock'), box = $('sayBox');
  const c = COMPS[cur];

  if(!lastAction || lastAction.compId !== c.id || lastAction.star !== undefined){
    block.style.display = 'none';
    return;
  }
  block.style.display = 'block';

  /* 从引导页载入：整体体检 */
  if(lastAction.auto){
    const ms = missed[c.id] || new Set();
    const real = c.units.map((u,i)=>({u,i})).filter(x=>!x.u.syn);
    const gone = real.filter(x=> ms.has(x.i));
    const carryGone = gone.some(x=> x.u.carry);
    if(!gone.length){
      box.innerHTML = wrapSay(`<p class="who">作战助手</p>
        <p>你手上的牌正好凑齐了 <span class="hl">${c.name}</span>。直接照左边的棋盘摆，按下面的运营节奏走。</p>`);
      return;
    }
    const head = carryGone
      ? `<p>你手上缺了主 C <span class="bad">${c.units.find(u=>u.carry).n}</span>，这套的火力线是断的。硬打大概率第五第六，不如现在就想好退路。</p>`
      : `<p>你手上有 ${real.length - gone.length} 个，还差 <span class="bad">${gone.length}</span> 个位置。下面按重要程度排了替代方案。</p>`;
    const rank = gone.filter(x=>x.u.carry).concat(gone.filter(x=>!x.u.carry));
    box.innerHTML = wrapSay(`<p class="who">作战助手 · 已按你的手牌体检</p>${head}
      <div class="altlist" style="margin-top:8px">${rank.slice(0,4).map(x=>`
        <div class="alt"><b>缺 ${x.u.n}</b><span>${x.u.alt[0][0]} —— ${x.u.alt[0][1]}</span></div>`).join('')}</div>
      ${carryGone && c.pivot ? `<div class="act">${c.pivot.map(([to,why])=>
        `<button class="pri" data-pivot="${to}">转 ${compName(to)}</button>`).join('')}</div>` : ''}`);
    bindSayActs();
    return;
  }

  /* 手动点掉某个棋子 */
  const i = lastAction.unitIdx;
  const u = c.units[i];
  if(lastAction.removed){
    box.innerHTML = wrapSay(`<p class="who">作战助手</p>
      <p>已把 <span class="hl">${u.n}</span> 加回来，${u.t.length?`${u.t.join('、')} 的计数同步加回去了`:'羁绊不受影响'}。</p>`);
    return;
  }

  const brokenNow = lastAction.diff.filter(d=> d[2] < d[3]);
  const ms = missed[c.id] || new Set();
  const carryGone = u.carry;
  const altRows = u.alt.map(([nm,note])=>
    `<div class="alt"><b>${nm}</b>${note?`<span>${note}</span>`:''}</div>`).join('');

  let impact;
  if(brokenNow.length){
    impact = `影响：${brokenNow.map(d=>`<span class="bad">${d[0]} ${d[1]}→${d[2]}/${d[3]}（掉档）</span>`).join('、')}。`;
  } else if(lastAction.diff.length){
    impact = `影响：${lastAction.diff.map(d=>`${d[0]} ${d[1]}→${d[2]}/${d[3]}`).join('、')}，<span class="ok">还没跌破成型线</span>。`;
  } else {
    impact = `影响：<span class="ok">羁绊数量不变</span>，这个位置是功能位，少了他不塌。`;
  }
  if(carryGone){
    impact += ` <span class="bad">而且这是主 C</span>——整套的输出来源，不是换个前排就能补的。`;
  }

  box.innerHTML = wrapSay(`<p class="who">作战助手 · 你标了「没拿到 ${u.n}」</p>
    <p>${impact}</p>
    <p style="margin-top:6px">替代方案：</p>
    <div class="altlist">${altRows}</div>
    ${carryGone && c.pivot ? `<div class="act">
      ${c.pivot.map(([to,why])=>`<button class="pri" data-pivot="${to}">转 ${compName(to)}</button>`).join('')}
    </div>` : `<div class="act"><button data-undo="${i}">点错了，撤销</button></div>`}`);
  bindSayActs();
}
function wrapSay(inner){
  return `<div class="say"><div class="av">🧭</div><div class="body">${inner}</div></div>`;
}
function compName(id){ const c = COMPS.find(x=>x.id===id); return c ? c.name : id; }
function bindSayActs(){
  $('sayBox').querySelectorAll('[data-pivot]').forEach(el=>{
    el.addEventListener('click', ()=> loadComp(el.dataset.pivot));
  });
  $('sayBox').querySelectorAll('[data-undo]').forEach(el=>{
    el.addEventListener('click', ()=> toggleMiss(+el.dataset.undo));
  });
}

/* ===== 羁绊 ===== */
function renderTraits(){
  const c = COMPS[cur];
  const ms = missed[c.id] || new Set();
  const count = {};
  c.units.forEach((u,i)=>{ if(!ms.has(i)) u.t.forEach(t=> count[t] = (count[t]||0)+1); });

  const rows = c.traits.map(([name, need])=>{
    const have = count[name] || 0;
    const ok = have >= need;
    const pct = Math.min(100, Math.round(have/need*100));
    return `<div class="traitrow ${ok?'ok':'broken'}">
      <span class="tn">${name}</span>
      <span class="bar"><i style="width:${pct}%"></i></span>
      <span class="cnt">${have}/${need}</span>
    </div>`;
  }).join('');

  const broken = c.traits.filter(([n,need]) => (count[n]||0) < need);
  $('traitList').innerHTML = rows + (broken.length
    ? `<div class="alert bad" style="margin-top:10px"><span>⚠️</span><div>
        <b>${broken.map(b=>b[0]).join('、')} 掉档了</b>
        <div class="txt">这几条已经跌破成型所需的数量。补人或者接受降级——降档以后如果还打不过，就该考虑转线了。</div></div></div>`
    : `<div class="alert good" style="margin-top:10px"><span>✓</span><div>
        <b>羁绊齐全</b><div class="txt">所有羁绊都达到成型数量，照这个阵容打。</div></div></div>`);
}

/* ===== 还差什么 ===== */
function renderMiss(){
  const c = COMPS[cur];
  const ms = missed[c.id] || new Set();
  const block = $('missBlock');
  if(ms.size === 0){ block.style.display = 'none'; return; }
  block.style.display = 'block';

  const rows = [...ms].sort((a,b)=>{
    const ca = c.units[a].carry ? -1 : 0, cb = c.units[b].carry ? -1 : 0;
    return ca - cb;
  }).map(i=>{
    const u = c.units[i];
    const alts = u.alt.slice(0,2).map(([nm,note])=>
      `<div class="alt"><b>${nm}</b>${note?`<span>${note}</span>`:''}</div>`).join('');
    return `<div style="margin-bottom:11px">
      <div style="font-size:12.5px; margin-bottom:4px">
        ${u.carry?'👑 ':''}<b style="color:${u.carry?'var(--gold)':'var(--txt)'}">缺 ${u.n}</b>
        <span style="color:var(--faint);font-size:11.5px">（${u.c} 费 · ${u.r}）</span>
      </div>
      <div class="altlist">${alts}</div>
    </div>`;
  }).join('');

  const carryIdx = c.units.findIndex(u=>u.carry);
  const carryGone = carryIdx >= 0 && ms.has(carryIdx);
  const head = carryGone
    ? `<div class="alert bad"><span>⛔</span><div><b>主 C 没了，骨架就散了</b>
        <div class="txt">别硬留，按下面的方案转线。硬撑通常是第五第六，不如早转保住前四。</div></div></div>`
    : `<div class="alert warn"><span>ℹ️</span><div><b>缺 ${ms.size} 个位置</b>
        <div class="txt">按下面的替代填坑，注意羁绊数量会跟着变。</div></div></div>`;
  $('missPanel').innerHTML = head + rows;
}

/* ===== 主 C / 文本 / 阵容码 ===== */
/* 角色归类：主C(carry) / 副C / 主T / 副T —— 数据有显式标注就用，缺了按装备和费用兜底推导 */
function pickRoles(c){
  const us = c.units.filter(u=>!u.syn);
  const mainC = us.find(u=>u.carry) || us.find(u=>u.r && u.r.includes('主 C')) || null;
  let mainT = us.find(u=>u.r && u.r.startsWith('主坦')) || null;
  let subT  = us.find(u=>u.r && u.r.startsWith('副坦')) || null;
  let subC  = us.find(u=>u!==mainC && u.r && u.r.includes('副 C')) || null;
  const power = (u, onlyDef) => (u.it||[]).filter(i=>!onlyDef || i.k==='def').length*10 + u.c;
  if(!mainT || !subT){
    const fronts = us.filter(u=>u.row===0 && u!==mainC && u!==mainT && u!==subT)
                     .sort((a,b)=>power(b,true)-power(a,true));
    if(!mainT) mainT = fronts.shift() || null;
    if(!subT)  subT  = fronts.shift() || null;
  }
  if(!subC){
    const backs = us.filter(u=>u.row===1 && u!==mainC)
                    .sort((a,b)=>power(b,false)-power(a,false));
    subC = backs[0] || null;
  }
  return {mainC, subC, mainT, subT};
}

/* 当前阵容主视觉：只读现有阵容与本局状态，不另存一份摘要数据 */
function renderCompHero(){
  const box = $('compHero');
  if(!box) return;
  const c = COMPS[cur];
  const R = pickRoles(c);
  const heroUnit = R.mainC || c.units.find(u=>!u.syn) || c.units[0];
  if(!heroUnit){ box.innerHTML = ''; return; }
  const realCount = c.units.filter(u=>!u.syn).length;
  const pg = compProgress(c);
  const roles = [['副 C',R.subC],['主 T',R.mainT]].filter(x=>x[1] && x[1]!==heroUnit);
  const traits = (c.traits || []).slice(0,5).map(t=>{
    const name = Array.isArray(t) ? t[0] : t;
    const need = Array.isArray(t) ? t[1] : '';
    return `<span class="comp-trait"><b>${need}</b>${name}</span>`;
  }).join('');
  const items = (heroUnit.it || []).slice(0,3).map(it=>
    `<span class="it ${it.k}" data-item="${it.n}" title="${it.n}｜点开看合成路径">${itImgHTML(it.n)}</span>`
  ).join('');
  box.innerHTML = `
    <div class="comp-visual">
      <div class="hero-carry" data-hero="${heroUnit.n}" title="${heroUnit.n}｜${heroUnit.r || '核心棋子'}">${imgHTML(heroUnit)}</div>
      <div class="hero-role-stack">${roles.map(([tag,u])=>
        `<div class="hero-role" data-hero="${u.n}" title="${tag} · ${u.n}">${imgHTML(u)}<span>${tag}</span></div>`
      ).join('')}</div>
    </div>
    <div class="comp-overview">
      <div class="comp-kicker"><span class="tierchip ${c.tier}">${c.tier}</span><span>CURRENT COMP · 当前阵容</span></div>
      <h2>${c.name}</h2>
      <span class="comp-style">${c.style} · ${realCount} 人口</span>
      <p class="comp-brief">${flowBrief(c)}</p>
      <div class="comp-traits">${traits}</div>
      <div class="comp-core-items"><span>${heroUnit.n} 核心装备</span><div class="items">${items || '<span>按对局灵活补装</span>'}</div></div>
    </div>
    <div class="comp-actions">
      <button class="comp-action primary" type="button" data-action="copy-comp" ${c.code?'':'disabled'}>${c.code?'复制阵容码':'暂无阵容码'}</button>
      <a class="comp-action" href="history.html">记录这局</a>
      <a class="comp-action" href="#boardTitle">查看棋盘 ↓</a>
    </div>
    <dl class="comp-metrics">
      <div><dt>平均名次</dt><dd>${c.avg ? c.avg.toFixed(2) : '—'}</dd></div>
      <div><dt>阵容人口</dt><dd>${realCount}<small> 位</small></dd></div>
      <div><dt>已标星级</dt><dd>${pg.marked}<small> / ${pg.total}</small></dd></div>
      <div><dt>待补卡牌</dt><dd>${pg.cards}<small> 张</small></dd></div>
    </dl>`;
  const img = box.querySelector('.hero-carry img');
  if(img){ img.loading = 'eager'; img.fetchPriority = 'high'; }
}

function roleLine(cls, tag, u, ms){
  if(!u) return '';
  const gone = ms.has(COMPS[cur].units.indexOf(u));
  const items = (u.it||[]).map(i=>`<span class="it ${i.k}" data-item="${i.n}" title="${i.n}｜点开看合成路径" style="width:15px;height:15px">${itImgHTML(i.n)}</span>`).join('');
  return `<div class="roleline ${cls}${gone?' gone':''}" data-hero="${u.n}">
    <span class="rtag">${tag}</span>
    <span class="rface">${imgHTML(u)}</span>
    <span class="rname">${u.n}${gone?' · 缺':''}</span>
    <span class="rcost">${u.c}费</span>
    <span class="rits">${items}</span>
  </div>`;
}

function renderCarry(){
  const c = COMPS[cur];
  const ms = missed[c.id] || new Set();
  const R = pickRoles(c);
  const u = R.mainC;
  const head = $('rolesHead'), more = $('rolesMore');
  if(!u){
    $('carryBox').innerHTML = '<span style="color:var(--faint);font-size:12px">这套没有单点主 C</span>';
    head.style.display='none'; more.innerHTML='';
    return;
  }
  const gone = ms.has(c.units.indexOf(u));
  const items = u.it.map(i=>`<span class="it ${i.k}" data-item="${i.n}" title="${i.n}｜点开看合成路径" style="width:18px;height:18px">${itImgHTML(i.n)}</span>`).join('');
  $('carryBox').innerHTML = `
    <div style="${gone?'filter:grayscale(1) brightness(.6)':''}">${imgHTML(u)}</div>
    <div class="info">
      <b style="${gone?'color:var(--red);text-decoration:line-through':''}">${u.n}${gone?' · 缺':''}</b>
      <span>${u.c} 费 · ${u.r}</span>
      <div style="display:flex;gap:3px;margin-top:4px">${items}</div>
    </div>`;
  const lines =
    roleLine('r-subC','副 C', R.subC, ms) +
    roleLine('r-mainT','主 T', R.mainT, ms) +
    roleLine('r-subT','副 T', R.subT, ms);
  more.innerHTML = lines;
  head.style.display = lines ? 'flex' : 'none';
  renderAugs(R);
}

/* ---------- 天赋（自然之力天赋） ---------- */
function renderAugs(){
  const block = $('augBlock'), box = $('augBox');
  const c = COMPS[cur];
  const picks = window.TFT_AUG_PICKS && TFT_AUG_PICKS[c.id];
  if(!picks || !window.TFT_AUGS){ block.style.display='none'; return; }
  block.style.display='';

  const slot = augState.slot;
  const slotName = s => ['不限', '2-1', '3-2', '4-2', '5-1', '6-1'][s] || '不限';
  const ctl = `<div class="augctl">
    <label>当前回合
      <select data-action="slot">
        ${[0,1,2,3,4,5].map(s => `<option value="${s}"${s === slot ? ' selected' : ''}>${slotName(s)}</option>`).join('')}
      </select>
    </label>
    <button type="button" class="augreset" data-action="reset">清空已选</button>
  </div>`;
  const takenHtml = augState.taken.length
    ? `<div class="augtaken"><span>本局已选</span>${augState.taken.map(k => {
        const a = window.TFT_AUGS[k];
        return a ? `<button type="button" class="augtakenchip" data-action="untake" data-key="${k}" title="点击移除">${a.n}<i>×</i></button>` : '';
      }).join('')}</div>`
    : '';

  const ctx = { ...AUG_CTX, slot, taken: augState.taken, stageRules: AUG_STAGE_RULES };
  const { list: ranked, excluded } = rankAugmentPicks(c, picks, window.TFT_AUGS, ctx);
  const unavailable = excluded.filter(x => x.reason !== 'taken');
  const takenCount = excluded.length - unavailable.length;

  const reasonText = x => x.reason === 'stage'
    ? `${x.aug.n}（仅在 ${x.text} 出现）`
    : `${x.aug.n}（需要${[...x.missingTraits, ...x.missingUnits].join('、')}）`;
  const excludedNote = unavailable.length
    ? `<div class="aughint">已按当前局过滤 ${unavailable.length} 个不适用天赋：${unavailable.map(reasonText).join('；')}</div>`
    : '';
  const takenNote = takenCount ? `<div class="aughint">已自动排除本局已选 ${takenCount} 个。</div>` : '';

  const labels = ['主选', '次选', '备选'];
  const cards = ranked.map((x,i)=>`
    <div class="augcard${i===0?' is-main':''}">
      <div class="augtop">
        <span class="augserv">${labels[i]||'备选'}</span>
        <b class="augname">${x.aug.n}</b>
        <span class="augtags">${x.tags.map(t=>`<i class="augtag">${TAG_LABEL[t]||t}</i>`).join('')}</span>
        <button type="button" class="augtake" data-action="take" data-key="${x.key}">拿这个</button>
      </div>
      ${x.aug.d?`<div class="augdesc">${x.aug.d}</div>`:''}
      <div class="augwhy">${x.reason}</div>
    </div>`).join('');

  const empty = ranked.length ? '' :
    `<div class="aughint">当前筛选下没有可推荐的天赋：可能推荐都带阵容门槛，或已被你标记为已选。优先拿通用战力或经济类天赋。</div>`;

  box.innerHTML = ctl + takenHtml + cards + empty +
    `<div class="aughint">只展示当前局可用的天赋：排除本局已选、阵容门槛不符，以及阶段规则不允许的；同名天赋有银/金/彩三档，游戏内数值为准。</div>` +
    takenNote + excludedNote;
}

/* ---------- 装备优先级 / 冲突 ---------- */
function renderItemPlan(){
  const block = $('itemPlanBlock'), box = $('itemPlanBox');
  if(!block || !box) return;
  const c = COMPS[cur];
  const plan = PLANS[c.id];
  const rows = c.units.filter(u=>!u.syn && u.it && u.it.length);
  if(!rows.length){ block.style.display='none'; return; }
  const conflicts = itemConflicts(c);
  const comps = componentPriority(c).slice(0,4);
  block.style.display='';
  box.innerHTML = `
    ${plan && plan.carousel ? `<div class="ipcarousel"><b>选秀优先</b>${plan.carousel}</div>` : ''}
    ${comps.length ? `<div class="ipcomps"><b>散件需求</b>${comps.map(x=>`<span>${x.name}<i>×${x.n}</i></span>`).join('')}</div>` : ''}
    ${conflicts.length ? `<div class="ipwarn">装备冲突：${conflicts.map(x=>`${x.name}（${x.units.join(' / ')}）`).join('；')}</div>` : ''}
    ${rows.map(u=>`
      <div class="iprow">
        <span class="ipname${u.carry?' carry':''}">${u.n}${u.carry?' · 主C':''}</span>
        <span class="ipitems">${u.it.map(i=>`<span class="it ${i.k}" data-item="${i.n}" title="${i.n}｜点开看合成路径">${itImgHTML(i.n)}</span>`).join('')}</span>
      </div>`).join('')}
    <div class="aughint">同一件成装挂在两个英雄身上会提示冲突；点装备可看合成路径和谁在用。</div>`;
}

/* ===== 阶段经济 / 装备节奏：按运营风格归档 ===== */
const ECON = {
  reroll1: {
    early:{pop:'4 → 5 人口，不点升级', spend:false, gold:'留 40～50 金吃满利息，血可以掉，经济不能断', act:'只抓体系一费，见到就买；不为打工牌 D 一次牌'},
    mid:{pop:'5 人口原地停，一级都不升', spend:true, gold:'3-1 一把 D 到 0，出三星立刻停手', act:'一费三星就是这套的强度，早搜牌池最干净'},
    late:{pop:'三星出来 4-1 上 6、4-5 上 7', spend:false, gold:'重新存回 50，只用利息补牌', act:'补四费前排和羁绊位，多出来的装备给副 C'}
  },
  reroll6: {
    early:{pop:'2-1 升 4、2-5 升 5、3-2 前上 6', spend:false, gold:'一路存到 50 金，5 级只吃利息不 D', act:'打工牌扛住血量，体系低费见到就抓'},
    mid:{pop:'6 人口停手，别上 7', spend:true, gold:'60 金以上开 D，D 到 40～50 就停', act:'追 2～3 个三星；血量掉到 35 以下先补质量再说人口'},
    late:{pop:'三星齐了 4-5 上 7、5-1 上 8', spend:false, gold:'存 50 吃息，留 20～30 补强', act:'补四费核心和最后一个羁绊位'}
  },
  reroll7: {
    early:{pop:'按正常节奏，3-5 前上 7', spend:false, gold:'存 50 吃满利息，一次都别 D', act:'前期只打工过渡，不为过渡牌花一块钱'},
    mid:{pop:'7 人口停手', spend:true, gold:'50 以上开 D，D 到 30 停', act:'追三费主 C 三星；血量低于 35 先把质量补起来'},
    late:{pop:'5 阶段拉 8 补最后一张', spend:false, gold:'存 40 再补牌', act:'阵容锁死之后只补羁绊和装备'}
  },
  reroll3: {
    early:{pop:'正常升到 6', spend:false, gold:'存 50，不 D 牌', act:'打工牌顶住，三费体系牌见到就留'},
    mid:{pop:'4-1 上 7', spend:true, gold:'7 级 D 到 30 停手', act:'追三费三星，这是这套唯一的胜负手'},
    late:{pop:'三星后上 8', spend:false, gold:'存 40 补强', act:'补四费前排和副 C，站位移到最终位置'}
  },
  fast8: {
    early:{pop:'2-1 升 4、2-5 升 5、3-2 升 6', spend:false, gold:'血量健康就存到 50 吃满 5 利息', act:'只花升级钱，绝不 D 牌'},
    mid:{pop:'4-1 升 7；血量多就不 D', spend:false, gold:'留 40～50 过完 4 阶段', act:'用利息白嫖二星过渡，别为一张四费提前梭哈'},
    late:{pop:'4-5 ～ 5-1 升 8', spend:true, gold:'8 级 D 到 20～30 找核心四费', act:'核心二星就停手存钱；血量掉到 30 以下提前 D'}
  },
  fast9: {
    early:{pop:'2-1 升 4、2-5 升 5、3-2 升 6，血优先', spend:false, gold:'存 50 吃满利息', act:'打工牌顶血，不 D、不追牌'},
    mid:{pop:'4-1 升 7、4-5 升 8，全程不 D', spend:false, gold:'50 金以上只用利息，别破 40', act:'稳住血量等五费池，掉点血也别慌'},
    late:{pop:'5-2 ～ 5-5 上 9', spend:true, gold:'9 级 D 到 10～20', act:'五费到手就上，装备全堆主 C'}
  }
};
function econKey(style){
  if(/一费赌狗/.test(style)) return 'reroll1';
  if(/七级慢/.test(style)) return 'reroll7';
  if(/六人口|六级停手/.test(style)) return 'reroll6';
  if(/三费赌狗/.test(style)) return 'reroll3';
  if(/上九|九人口/.test(style)) return 'fast9';
  return 'fast8';
}

function renderStages(){
  const c = COMPS[cur];
  const real = c.units.filter(u=>!u.syn);
  const byCost = k => real.filter(u=>u.c<=k);
  let early = byCost(2);
  let earlyNote = '低费牌先上场打工，抢到的散件先给主 C 存着，保血量保经济';
  if(early.length < 2){
    early = real.slice().sort((a,b)=>a.c-b.c).slice(0,3);
    earlyNote = '这套低费牌少，前期先拿通用前排（护卫/斗士）和体系牌打工过渡，别硬凑';
  }
  const mid = byCost(3);
  const plan = ECON[econKey(c.style)] || ECON.fast8;
  /* 装备顺序：主 C 的三件按 1→2→3 拆到三个阶段 */
  const carry = c.units.find(u=>u.carry) || c.units.find(u=>u.r==='主 C') || c.units[0];
  const its = ((carry && carry.it) || []).map(i=>i.n);
  const EQNOTE = [
    '散件不攒，先凑主 C 第一件核心；大剑/反曲弓别丢给打工牌',
    '第二件成型，主 C 开始接管比赛',
    '第三件看对手补：前排厚换破甲，回血多换重伤'
  ];
  const stages = [
    {tag:'前期', cls:'e', when:'2-1 ～ 3-1', list:early, note:earlyNote, p:plan.early, eq:0},
    {tag:'中期', cls:'m', when:'3-2 ～ 4-1', list:mid.length>=early.length?mid:real.slice().sort((a,b)=>a.c-b.c).slice(0,Math.max(4,early.length+2)), note:'三费核心到位，先给主 C 合两件装备，开始 D 牌抬质量', p:plan.mid, eq:1},
    {tag:'成型', cls:'l', when:'5 阶段以后', list:real, note:'拉满人口换上最终阵容，追三星、补齐第三件装', p:plan.late, eq:2}
  ];
  const row = s => {
    const avs = s.list.map(u=>`
      <div class="savatar" data-hero="${u.n}" title="${u.n}｜${COST_NAME[u.c]}｜${u.r}">
        ${imgHTML(u)}
        <div class="sn">${u.n}</div>
      </div>`).join('');
    const eqName = its[s.eq];
    const eqHTML = eqName
      ? `<span>${itImgHTML(eqName)}<b>${eqName}</b> — ${EQNOTE[s.eq]}</span>`
      : `<span>${its.length ? '主 C 第三件按对局补，先看上面「主 C」卡片' : '这套装备跟着主 C 走，见上方「主 C」卡片'}</span>`;
    return `<div class="stagerow">
      <div class="stagewrap"><div class="stagetag ${s.cls}">${s.tag}</div><div class="stagewhen">${s.when}</div></div>
      <div class="stageunits" style="flex-direction:row; flex-wrap:wrap">${avs}
        <div class="stageplan">
          <div class="pl"><span class="k lv">人口</span><span>${s.p.pop}</span></div>
          <div class="pl"><span class="k ${s.p.spend?'spend':'save'}">${s.p.spend?'花钱':'存钱'}</span><span>${s.p.gold}</span></div>
          <div class="pl"><span class="k eq">装备</span>${eqHTML}</div>
          <div class="pl"><span class="k" style="background:rgba(255,255,255,.05); color:var(--faint); border:1px solid var(--line)">打法</span><span>${s.p.act}</span></div>
        </div>
        <div class="stagenote">${s.note}</div>
      </div>
    </div>`;
  };
  $('stageBox').innerHTML = stages.map(row).join('');
}

function renderText(){
  const c = COMPS[cur];
  $('boardTitle').textContent = c.name + ' · ' + c.units.filter(u=>!u.syn).length + ' 人口 · ' + c.style;
  $('flowTxt').innerHTML = c.flow;
  $('detailTxt').innerHTML =
    `<b style="color:var(--gold)">站位</b><br>${c.pos}<br><br>` +
    `<b style="color:var(--gold)">常见错误</b><br>${c.mistakes.map(m=>'· '+m).join('<br>')}<br><br>` +
    `<b style="color:var(--gold)">什么时候放弃</b><br>${c.giveUp}`;
  $('codeBox').innerHTML = c.code
    ? `<span>${c.code}</span><button onclick="copyCode('${c.code}',this)">复制</button>`
    : `<span style="color:var(--faint);font-family:inherit">这套没有官方阵容码，按棋盘摆就行</span>`;
}
function copyCode(txt, btn){
  navigator.clipboard.writeText(txt).then(()=>{
    btn.textContent='已复制'; setTimeout(()=>btn.textContent='复制',1500);
  }).catch(()=>{ btn.textContent='手动复制'; });
}

function renderPosPanel(){
  const c = COMPS[cur];
  const box = document.getElementById('posBox');
  if (!box) return;
  const pos = window.TFT_POS && TFT_POS.POS[c.id];
  box.innerHTML = pos ? TFT_POS.posPanelHTML(pos, c) : '';
}

function renderAll(){
  renderBoard(); renderTraits(); renderMiss(); renderCarry(); renderText(); renderStages(); renderPosPanel(); renderSay(); renderItemPlan(); renderCompHero();
}

/* ============================================================
   toast / 切页
   ============================================================ */
let toastTimer;
function toast(main, sub){
  const el = $('toast');
  $('toastTxt').innerHTML = `<b>${main}</b>${sub?`<span style="color:var(--dim);margin-left:6px">${sub}</span>`:''}`;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(()=> el.classList.remove('on'), 2400);
}

function segTab(name){
  document.querySelectorAll('.tabs button').forEach(b=> b.classList.toggle('on', b.dataset.tab===name));
  document.querySelectorAll('section.tab').forEach(s=> s.classList.toggle('on', s.id === 'tab-'+name));
}
document.querySelectorAll('.tabs button').forEach(b=>{
  b.addEventListener('click', ()=> segTab(b.dataset.tab));
});

/* ============================================================
   手机手势：左右滑动切换页签（像手机 App 一样）
   1) 起手在输入框/页签条上 → 不接管
   2) 起手在横滚容器上 → 该容器还能往这个方向滚就交给它，滚到头了就把手势还给页面
   3) 已经滚到页面最底 + 右滑 → 直接退出回主页（App 的返回手势）
   4) 页签已经在最左/最右还继续往外滑 → 退出回主页
   ============================================================ */
(function(){
  const ORDER = ['guide','lib','stats','dex'];
  let sx = 0, sy = 0, active = false, scrollEl = null, hardBlock = false;

  function atPageBottom(){
    const d = document.documentElement;
    const y = window.pageYOffset || d.scrollTop || 0;
    return y + window.innerHeight >= d.scrollHeight - 80;
  }
  function goHome(){
    if (window.tftGo) window.tftGo('./index.html');
    else location.href = './index.html';
  }

  document.addEventListener('touchstart', e=>{
    if (e.touches.length !== 1) { active = false; return; }
    const t = e.touches[0];
    sx = t.clientX; sy = t.clientY; active = true;
    const el = e.target.closest ? e.target.closest('.kscroll, .hscroll') : null;
    scrollEl = el || null;
    hardBlock = !!(e.target.closest && e.target.closest('.tabs, .rankbar, input, textarea, select'));
  }, {passive:true});

  document.addEventListener('touchend', e=>{
    if (!active) return;
    active = false;
    if (hardBlock) return;
    const t = e.changedTouches && e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - sx, dy = t.clientY - sy;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.3) return;

    /* 横滚容器：还能往这个方向滚就让它滚，滚到头才交还手势 */
    if (scrollEl){
      const canScroll = dx > 0
        ? scrollEl.scrollLeft > 2
        : scrollEl.scrollLeft < scrollEl.scrollWidth - scrollEl.clientWidth - 2;
      if (canScroll) return;
    }

    /* 翻到最底还往右滑 = 退出（不用非得滑到最左边那个页签） */
    if (dx > 0 && atPageBottom()) { goHome(); return; }

    const onBtn = document.querySelector('.tabs button.on');
    let i = ORDER.indexOf(onBtn && onBtn.dataset.tab);
    if (i < 0) i = 0;
    const ni = dx < 0 ? i + 1 : i - 1;      /* 左滑 → 下一屏，右滑 → 上一屏 */
    if (ni < 0 || ni >= ORDER.length) {
      /* 已经在最边缘还继续往外滑 = 手机 App 的退出手势：返回主页 */
      goHome();
      return;
    }
    segTab(ORDER[ni]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, {passive:true});
})();


/* ============================================================
   初始化
   ============================================================ */
initSelector(); initPool(); renderHand(); renderAdvice();
renderAll();

/* ===== 事件委托：绑一次，渲染不再重绑（性能优化） ===== */
$('selector').addEventListener('click', e=>{
  const el = e.target.closest('.selcard'); if(!el) return;
  cur = +el.dataset.i;
  if(!missed[COMPS[cur].id]) missed[COMPS[cur].id] = new Set();
  lastAction = null;
  renderSelector(); renderAll();
});
$('compHero').addEventListener('click', e=>{
  const btn = e.target.closest('[data-action="copy-comp"]');
  if(!btn || !COMPS[cur].code) return;
  copyCode(COMPS[cur].code, btn);
});
$('poolBox').addEventListener('click', e=>{
  const el = e.target.closest('.pchip'); if(!el) return;
  const k = el.dataset.k;
  hand.has(k) ? hand.delete(k) : hand.add(k);
  renderHand(); renderPool(); renderAdvice();
});
$('handBox').addEventListener('click', e=>{
  const el = e.target.closest('.hchip'); if(!el) return;
  hand.delete(el.dataset.k);
  renderHand(); renderPool(); renderAdvice();
});
$('board').addEventListener('click', e=>{
  const starBox = e.target.closest('.stars');
  if (starBox){
    e.stopPropagation();
    const c = COMPS[cur]; if(!c) return;
    const i = +starBox.dataset.i;
    if (i < 0 || i >= c.units.length) return;
    const u = c.units[i];
    const nowS = starOf(c, i);
    const next = nowS >= 3 ? 0 : nowS + 1;
    setStar(c, i, next);
    lastAction = { compId:c.id, unitIdx:i, removed:next > 0, diff:[], star:next };
    renderAll();
    const tgt = targetStar(u);
    if(next === 0){
      toast(`「${u.n}」清零`, `这颗的目标是 ${'★'.repeat(tgt)}，重新往上点就行`);
    } else if(next >= tgt){
      toast(`「${u.n}」${'★'.repeat(next)} 已达标`, tgt < next ? '超出目标，不用再追了' : '这个位置可以不用再找了');
    } else {
      toast(`「${u.n}」标成 ${'★'.repeat(next)}`, `还差 ${CARD_COUNT[tgt] - CARD_COUNT[next]} 张升到 ${'★'.repeat(tgt)}`);
    }
    return;
  }
  const slot = e.target.closest('.slot');
  if (slot) toggleMiss(+slot.dataset.i, slot);
});

$('resetBtn').addEventListener('click', ()=>{
  missed[COMPS[cur].id] = new Set();
  stars[COMPS[cur].id] = {};
  lastAction = { compId:COMPS[cur].id, auto:true, count:0 };
  renderAll();
});

/* ============================================================
   账号：登录后恢复上次进度 + 自动保存到该账号
   ============================================================ */
function snapState(){
  const onBtn = document.querySelector('.tabs button.on');
  const m = {};
  COMPS.forEach(c=>{ if(missed[c.id] && missed[c.id].size) m[c.id] = [...missed[c.id]]; });
  const sv = {};
  COMPS.forEach(c=>{ if(stars[c.id] && Object.keys(stars[c.id]).length) sv[c.id] = Object.assign({}, stars[c.id]); });
  return { comp: cur, missed: m, stars: sv, hand: [...hand], mode: (onBtn && onBtn.dataset.tab) || 'guide', savedAt: Date.now() };
}
function applyState(st){
  if(!st) return;
  if(typeof st.comp === 'number' && COMPS[st.comp]) cur = st.comp;
  COMPS.forEach(c=> missed[c.id] = new Set((st.missed && st.missed[c.id]) || []));
  stars = {};
  if(st.stars) Object.keys(st.stars).forEach(k=>{ stars[k] = Object.assign({}, st.stars[k]); });
  hand.clear(); (st.hand || []).forEach(k=>{ if(poolMap.get(k)) hand.add(k); });
  renderSelector(); renderAll(); renderHand(); renderPool(); renderAdvice();
  if(st.mode) segTab(st.mode);
}
if(window.Auth){
  Auth.onReady(()=>{
    const st = Auth.data('board', null);
    if(st){ applyState(st); toast('已恢复上次进度', '选中的阵容、缺牌标记和手牌都回来了'); }
    let last = JSON.stringify(snapState());
    setInterval(()=>{
      const s = snapState(), j = JSON.stringify(s);
      if(j !== last){ Auth.save('board', s); last = j; }
    }, 2000);
    window.addEventListener('beforeunload', ()=> Auth.save('board', snapState()));
  });
}

/* ============================================================
   图鉴 · 装备合成 / 英雄羁绊
   合成公式来源：腾讯新闻官方攻略《裁决95》《花仙小炮》《魔战士易大师》
   《魔女拉克丝》《黑荆棘献祭流》装备表交叉验证（2026-11-10）
   ============================================================ */
(function(){
'use strict';

/* 基础散件（10 种合成原料） */


/* 成装：r=两件散件 / null=神器无法合成，g=类别，d=一句话 */


/* 别名归一：阵容里写的小名 → 标准名 */



const GCOL = {
  ad:    {n:'物理输出', bg:'linear-gradient(150deg,#ff9b8a,#e8604f)'},
  ap:    {n:'法系输出', bg:'linear-gradient(150deg,#c4a6ff,#8b63e8)'},
  def:   {n:'坦克防御', bg:'linear-gradient(150deg,#8cc4ff,#4b86d6)'},
  util:  {n:'功能',     bg:'linear-gradient(150deg,#7fe6d8,#33b3a0)'},
  emblem:{n:'纹章',     bg:'linear-gradient(150deg,#ffd782,#e0a01f)'},
  base:  {n:'基础散件', bg:'linear-gradient(150deg,#dfe8f4,#9fb2c9)'}
};

/* 装备小字标签补齐 */
Object.assign(IT_SHORT, {'朔极之矛':'朔','棘刺背心':'棘','巨龙之爪':'爪','泰坦的坚决':'坦','日炎斗篷':'日','冕卫':'冕','纳什之牙':'纳'});
const IS = n => { const c = canon(n); return IT_SHORT[c] || (BASE[c] ? BASE[c].s : c[0]); };


/* 谁在用：装备 → [{阵容, 英雄, 全身装备}] */
const USES = {};
COMPS.forEach(c=> c.units.forEach(u=>{
  if(u.syn) return;
  (u.it||[]).forEach(x=>{ const k = canon(x.n); (USES[k] = USES[k]||[]).push({cn:c.name, hero:u.n, carry:!!u.carry, items:u.it||[]}); });
}));

/* ---- 弹层 ---- */
let mask = null;
function ensureMask(){
  if(mask) return;
  mask = document.createElement('div');
  mask.className = 'mask';
  mask.innerHTML = '<div class="pop"><button class="x" type="button">✕</button><div id="popBody"></div></div>';
  document.body.appendChild(mask);
  mask.addEventListener('click', e=>{
    if(e.target === mask || e.target.classList.contains('x')) mask.classList.remove('on');
  });
}
function openPop(html){ ensureMask(); document.getElementById('popBody').innerHTML = html; mask.classList.add('on'); }

/* ---- 装备详情 ---- */
function showItem(raw){
  const n = canon(raw);
  if(BASE[n]){
    const made = Object.keys(ITDB).filter(k=> ITDB[k].r && ITDB[k].r.includes(n));
    openPop(`<h3>${n}<span class="gtag" style="background:${GCOL.base.bg}">基础散件</span></h3>
      <div class="pdesc">${BASE[n].d}</div>
      <div class="sec">能合成这些成装（点开看路径）</div>
      <div class="whocheds">${made.length ? made.map(k=>`<span class="wc" data-item="${k}" style="cursor:pointer">${k}</span>`).join('') : '<span class="wc">暂无</span>'}</div>`);
    return;
  }
  const it = ITDB[n];
  if(!it){
    openPop(`<h3>${n}<span class="gtag" style="background:${GCOL.emblem.bg}">特殊装备</span></h3>
      <div class="pdesc">神器 / 特殊装备：不能用散件合成，一般来自强化符文（如便携锻炉）或系统发放。</div>`);
    return;
  }
  const g = GCOL[it.g];
  const recipe = it.r ? `
    <div class="recipe">
      <div class="rcol"><div class="rbase">${itImgHTML(it.r[0])}</div><div class="rname">${it.r[0]}</div></div>
      <div class="rop">+</div>
      <div class="rcol"><div class="rbase">${itImgHTML(it.r[1])}</div><div class="rname">${it.r[1]}</div></div>
      <div class="rop">→</div>
      <div class="rcol"><div class="ritem" style="background:${g.bg}">${itImgHTML(n)}</div><div class="rname"><b style="color:var(--gold)">${n}</b></div></div>
    </div>` : `<div class="pdesc" style="color:var(--gold)">神器：不能用散件合成，来自强化符文或系统发放。</div>`;
  const users = USES[n] || [];
  openPop(`<h3>${n}<span class="gtag" style="background:${g.bg}">${g.n}</span></h3>
    ${recipe}
    <div class="pdesc">${it.d}</div>
    <div class="sec">17 套阵容里谁要它 · 点小图标看其他装备</div>
    ${users.length ? users.map(x=>`
      <div class="compline">
        <span class="cn"><b style="color:var(--gold)">${x.hero}</b>${x.carry?'（主C）':''} · ${x.cn}</span>
        <span class="whitems">${x.items.map(i=>`<span class="it ${i.k}" data-item="${i.n}" title="${i.n}">${itImgHTML(i.n)}</span>`).join('')}</span>
      </div>`).join('') : '<div class="whocheds"><span class="wc">当前阵容库暂未用到，可按需灵活合成</span></div>'}`);
}

/* ---- 英雄详情 ---- */
function showHero(name){
  const p = poolMap.get(name);
  if(!p) return;
  const uses = [];
  COMPS.forEach(c=> c.units.forEach(u=>{ if(!u.syn && u.n === name) uses.push({c, u}); }));
  const tgt = p.c >= 4 ? '二星' : '三星';
  openPop(`<div class="hpop-top">
      ${imgHTML(p)}
      <div style="min-width:0">
        <h3 style="margin:0 0 5px">${p.n}</h3>
        <div class="pdesc" style="margin:0"><b style="color:${COST_COLOR[p.c]}">${COST_NAME[p.c]}</b> · 通常养到 <b style="color:var(--gold)">${tgt}</b>${p.in.length?` · <b style="color:var(--gold)">${p.in.length}</b> 套阵容在用`:''}</div>
      </div>
    </div>
    <div class="sec">羁绊（牵绊）</div>
    <div class="traits">${[...p.traits].map(t=>`<span class="tt">${t}</span>`).join('')}</div>
    ${uses.length ? `<div class="sec">登场阵容与该带什么装备 · 点装备看合成路径</div>
      ${uses.map(x=>`
      <div class="compline">
        <span class="cn">${x.c.name}${x.u.carry?' · <b style="color:var(--gold)">主C</b>':''}</span>
        <span class="whitems">${(x.u.it||[]).map(i=>`<span class="it ${i.k}" data-item="${i.n}" title="${i.n}">${itImgHTML(i.n)}</span>`).join('') || '<span style="font-size:11px;color:var(--faint)">捡剩余散件</span>'}</span>
      </div>`).join('')}` : '<div class="pdesc">当前 17 套阵容没有它的位置——手上来了可以当打工牌过渡。</div>'}`);
}

/* ---- 全局点击代理（capture 阶段拦截，不触发缺牌标记） ---- */
document.addEventListener('click', e=>{
  const itEl = e.target.closest('.it[data-item], .bchip[data-item], .dchip[data-item], .wc[data-item]');
  if(itEl){ e.stopPropagation(); showItem(itEl.dataset.item); return; }
  const hEl = e.target.closest('[data-hero]');
  if(hEl){ e.stopPropagation(); showHero(hEl.dataset.hero); }
}, true);

/* ---- 图鉴渲染 ---- */
function renderDex(){
  const bx = document.getElementById('dexBase');
  if(!bx) return;
  bx.innerHTML = Object.keys(BASE).map(n=>`
    <div class="bchip" data-item="${n}"><div class="bi">${itImgHTML(n)}</div><div class="bn">${n}</div></div>`).join('');
  const groups = document.getElementById('dexGroups');
  groups.innerHTML = ['ad','ap','def','util','emblem'].map(g=>{
    const list = Object.keys(ITDB).filter(n=> ITDB[n].g === g);
    return `<div class="dexh" style="margin-top:12px">${GCOL[g].n}</div>
      <div class="dexgrid">${list.map(n=>{
        const it = ITDB[n];
        const recipe = it.r ? `<span class="mini" style="background:${GCOL.base.bg}">${itImgHTML(it.r[0])}</span>+<span class="mini" style="background:${GCOL.base.bg}">${itImgHTML(it.r[1])}</span>` : '<span class="mini" style="background:#3a4457;color:#9fb2c9">神</span>';
        return `<div class="dchip" data-item="${n}">
          <div class="di" style="background:${GCOL[g].bg}">${itImgHTML(n)}</div>
          <div class="dt"><b>${n}</b><span>${recipe} ${it.r ? it.r[0]+' + '+it.r[1] : '神器'}</span></div>
        </div>`;
      }).join('')}</div>`;
  }).join('');
}

/* ---- 英雄图鉴渲染 ---- */
let heroCost = 0;
function renderHeroes(){
  const fl = document.getElementById('hFilter');
  if(!fl) return;
  fl.innerHTML = [0,1,2,3,4,5].map(c=>`<button type="button" class="${heroCost===c?'on':''}" data-c="${c}">${c===0?'全部':COST_NAME[c]}</button>`).join('');
  fl.querySelectorAll('button').forEach(b=>{ b.addEventListener('click', ()=>{ heroCost = +b.dataset.c; renderHeroes(); }); });
  const wrap = document.getElementById('heroWrap');
  wrap.innerHTML = [1,2,3,4,5].map(c=>{
    const g = POOL.filter(p=> p.c === c && (!heroCost || heroCost === c));
    if(!g.length) return '';
    return `<div class="poolgroup">
      <div class="gl"><i style="background:${COST_COLOR[c]}"></i>${COST_NAME[c]} · ${g.length} 个</div>
      <div class="herogrid">${g.map(p=>`
        <div class="hcard" data-hero="${p.n}" data-cost="${p.c}" title="${p.n}｜${[...p.traits].join('·')}">
          ${imgHTML(p)}
          <div class="hn">${p.n}</div>
          ${p.in.length?`<div class="hin">${p.in.length} 套在用</div>`:'<div class="hin" style="color:var(--faint)">打工牌</div>'}
        </div>`).join('')}</div></div>`;
  }).join('');
}

window.BASE = BASE;   /* 修复：跨脚本块的装备兜底引用（BASE 原本被闭包私有化，导致部分阵容点开渲染中断） */
window.IS = IS;
renderDex();
renderHeroes();
})();
/* 内联 onclick 需要全局函数 */
window.copyCode = copyCode;

/* 海克斯面板：当前位置 + 本局已选（事件委托，重绘不影响） */
const augBoxEl = $('augBox');
if (augBoxEl) {
  augBoxEl.addEventListener('click', e => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const act = btn.dataset.action, key = btn.dataset.key;
    if (act === 'take' && key && !augState.taken.includes(key)) {
      augState.taken.push(key);
      saveAugState();
      renderAugs();
    } else if (act === 'untake' && key) {
      augState.taken = augState.taken.filter(k => k !== key);
      saveAugState();
      renderAugs();
    } else if (act === 'reset') {
      augState.taken = [];
      saveAugState();
      renderAugs();
    }
  });
  augBoxEl.addEventListener('change', e => {
    if (e.target && e.target.dataset.action === 'slot') {
      augState.slot = Number(e.target.value) || 0;
      saveAugState();
      renderAugs();
    }
  });
}

/* 手机底部导航（桌面端自动隐藏） */
mountBottomNav([
  { key: 'guide', label: '作战', icon: '⚔', tab: 'guide' },
  { key: 'lib', label: '阵容', icon: '♟', tab: 'lib' },
  { key: 'stats', label: '数据', icon: '▤', tab: 'stats' },
  { key: 'me', label: '我的', icon: '☰', href: 'history.html' }
]);

/* 支持从其他页面带 hash 直接进入指定页签：board.html#lib */
const initialTab = (location.hash || '').replace('#', '');
if (['guide', 'lib', 'stats', 'dex'].includes(initialTab)) segTab(initialTab);
