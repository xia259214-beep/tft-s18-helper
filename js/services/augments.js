/* 云顶助手 · 海克斯（天赋）决策
   在人工推荐顺序的基础上，按天赋描述打标签，并结合阵容运营风格给出理由。
   不接 LLM，规则可解释、可调整。 */

const TAGS = [
  { k: 'econ', label: '经济', re: /(金币|经验|刷新|商店|利息|经济|储蓄|零花钱)/ },
  { k: 'combat', label: '战力', re: /(伤害|攻击|法强|攻速|暴击|生命|护甲|魔抗|吸血|治疗|护盾|处决)/ },
  { k: 'emblem', label: '纹章', re: /(纹章|羁绊)/ },
  { k: 'tempo', label: '节奏', re: /(复制|变形|升星|二星|三星|弈子|商店)/ }
];

export const TAG_LABEL = Object.fromEntries(TAGS.map(t => [t.k, t.label]));

export function augmentTags(aug) {
  const text = (aug && (aug.n || '') + (aug.d || '')) || '';
  const tags = TAGS.filter(t => t.re.test(text)).map(t => t.k);
  return tags.length ? tags : ['combat'];
}

function styleAffinity(comp) {
  const s = (comp && comp.style) || '';
  if (/上九|八人口|运营|九五/.test(s)) return ['econ', 'combat'];
  if (/追三|赌|六人口|七人口/.test(s)) return ['tempo', 'econ'];
  return ['combat'];
}

function reasonFor(tags, comp, isFirst) {
  const style = (comp && comp.style) || '这套阵容';
  if (tags.includes('econ')) return `经济向：${style}需要滚雪球，早拿经济天赋更顺。`;
  if (tags.includes('tempo')) return `节奏向：追三 / 升星是这套的核心，节奏类天赋直接加速成型。`;
  if (tags.includes('emblem')) return `纹章向：可以补羁绊或提前转线，阵容弹性更大。`;
  return isFirst ? '战力向：直接补强主 C 的输出或生存。' : '战力向：作为次选补强，看当局装备再定。';
}

/* ---------- 当前局可用性 ----------
   海克斯描述里的【...】分三类：
   1. 羁绊名（如【月蚀骑士】【战士】【坦克】）→ 当前阵容没有该羁绊则不可用；
   2. 弈子名（如【雷恩加尔】【卡兹克】）→ 当前阵容不带这张卡则不可用；
   3. 装备 / 道具 / 机制词（如【技能暴击】【装备重铸器】）→ 不是阵容门槛，不过滤。
   判定只依赖现有数据，不臆造阶段规则。 */

export function augmentRequirements(aug) {
  const text = ((aug && aug.n) || '') + ' ' + ((aug && aug.d) || '');
  const out = [];
  for (const m of text.matchAll(/【([^】]+)】/g)) {
    if (!out.includes(m[1])) out.push(m[1]);
  }
  return out;
}

function compTraitSet(comp) {
  const s = new Set();
  for (const t of (comp && comp.traits) || []) s.add(Array.isArray(t) ? t[0] : t);
  // 棋子在阵容里但羁绊尚未激活的，也算"搭得上"，避免误杀
  for (const u of (comp && comp.units) || []) {
    for (const t of u.t || []) s.add(t);
  }
  return s;
}

function compUnitSet(comp) {
  return new Set(((comp && comp.units) || []).map(u => u.n));
}

/* 描述里的简称（如【战士】）映射到数据里的羁绊名（狂战士 / 魔战士 / 重装战士） */
function traitCandidates(req, allTraits) {
  if (allTraits.has(req)) return [req];
  const out = [];
  for (const t of allTraits) {
    if (t.includes(req) || req.includes(t)) out.push(t);
  }
  return out;
}

/**
 * 判定规则：
 * - 羁绊类要求：描述涉及多个羁绊时，满足任意一个即视为搭得上（避免误杀）；
 * - 弈子类要求：「获得【A】或【B】」是二选一，满足任意一个即可；
 * - 装备 / 道具 / 机制词不作为门槛。
 * @returns {{ok:boolean, missingTraits:string[], missingUnits:string[]}}
 */
export function checkAugmentAvailability(aug, comp, ctx = {}) {
  const allTraits = ctx.allTraits || new Set();
  const allUnits = ctx.allUnits || new Set();
  const traits = compTraitSet(comp);
  const units = compUnitSet(comp);
  const traitReqs = [];
  const unitReqs = [];

  for (const req of augmentRequirements(aug)) {
    const candidates = traitCandidates(req, allTraits);
    if (candidates.length) traitReqs.push({ req, candidates });
    else if (allUnits.has(req)) unitReqs.push(req);
  }

  let traitOk = true, unitOk = true;
  const missingTraits = [];
  const missingUnits = [];

  if (traitReqs.length) {
    traitOk = traitReqs.some(r => r.candidates.some(t => traits.has(t)));
    if (!traitOk) missingTraits.push(...traitReqs.map(r => r.req));
  }
  if (unitReqs.length) {
    unitOk = unitReqs.some(r => units.has(r));
    if (!unitOk) missingUnits.push(...unitReqs);
  }

  return { ok: traitOk && unitOk, missingTraits, missingUnits };
}

/* 面板"当前回合"选项 → 实际回合（与 board 下拉一致） */
const ROUND_BY_SLOT = { 1: '2-1', 2: '3-2', 3: '4-2', 4: '5-1', 5: '6-1' };

function roundNum(r) {
  const m = /^(\d+)-(\d+)$/.exec(r || '');
  return m ? Number(m[1]) * 10 + Number(m[2]) : 0;
}

/* 规则来自 tftnote 的 Appearance：[[起始回合, 结束回合|null]]，支持多段区间 */
export function stageAllowed(rule, slot) {
  if (!slot || !rule) return true;
  const cur = roundNum(ROUND_BY_SLOT[slot]);
  if (!cur) return true;
  return (rule.ranges || []).some(([from, to]) => {
    const f = roundNum(from);
    const t = to ? roundNum(to) : Infinity;
    return cur >= f && cur <= t;
  });
}

/**
 * @param {object} comp 旧字段阵容对象（含 style / traits / units）
 * @param {string[]} picks 人工推荐的天赋 key 列表
 * @param {object} db 天赋字典 TFT_AUGS
 * @param {object} ctx 全羁绊 / 全弈子集合 + 对局状态
 *   ctx.allTraits / ctx.allUnits：识别羁绊与弈子门槛
 *   ctx.taken：本局已选天赋 key 数组（同名一局只能拿一次，直接排除）
 *   ctx.slot：当前回合 0 不限 / 1=2-1 / 2=3-2 / 3=4-2 / 4=5-1 / 5=6-1
 *   ctx.stageRules：出场阶段规则表（见 js/data/aug-rules.js，空表则不限制）
 * @returns {{list:Array, excluded:Array}}
 *   list：当前局可用且已排序；excluded：被过滤项，reason = taken | stage | trait
 */
export function rankAugmentPicks(comp, picks, db, ctx = {}) {
  const affinity = styleAffinity(comp);
  const takenSet = new Set(ctx.taken || []);
  const slot = Number(ctx.slot) || 0;
  const stageRules = ctx.stageRules || {};
  const list = [];
  const excluded = [];

  (picks || []).forEach((key, i) => {
    const aug = db && db[key];
    if (!aug) return;

    if (takenSet.has(key)) {
      excluded.push({ key, aug, reason: 'taken', missingTraits: [], missingUnits: [] });
      return;
    }

    const rule = stageRules[key];
    if (!stageAllowed(rule, slot)) {
      excluded.push({ key, aug, reason: 'stage', text: rule.text || '', missingTraits: [], missingUnits: [] });
      return;
    }

    const avail = checkAugmentAvailability(aug, comp, ctx);
    if (!avail.ok) {
      excluded.push({ key, aug, reason: 'trait', ...avail });
      return;
    }

    const tags = augmentTags(aug);
    const hits = tags.filter(t => affinity.includes(t)).length;
    const score = 100 - i * 8 + hits * 10;
    list.push({ key, aug, tags, score, reason: reasonFor(tags, comp, i === 0) });
  });

  list.sort((a, b) => b.score - a.score);
  return { list, excluded };
}
