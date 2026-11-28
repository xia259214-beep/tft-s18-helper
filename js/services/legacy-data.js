/* 云顶助手 · 旧版字段适配层
   统一 schema（js/data）→ 现有渲染逻辑需要的旧字段。
   P2 期间用它保证 board 行为不变；后续页面逐步改用新字段。 */
import { COMPS } from '../data/comps.js';
import { UNITS } from '../data/units.js';
import { TFT_STATS } from '../data/stats.generated.js';

const statsById = new Map((TFT_STATS.groups || []).map(g => [g.id, g]));

export function toLegacyComp(c) {
  const g = c.statsKey ? statsById.get(c.statsKey) : null;
  const plat = g && g.s ? (g.s.plat || g.s.emerald || null) : null;
  return {
    id: c.id,
    name: c.name,
    tier: c.tierManual || (g && g.tier) || 'B',
    avg: plat ? plat.place : null,
    top4: plat ? plat.top4 : null,
    win: plat ? plat.win : null,
    games: plat ? plat.games : null,
    style: c.style,
    code: c.code,
    traits: c.traits,
    flow: c.text.flow,
    pos: c.text.pos,
    mistakes: c.text.mistakes,
    giveUp: c.text.giveUp,
    pivot: c.text.pivot,
    units: c.units.map(u => ({
      n: u.name,
      id: u.ddId,
      c: u.cost,
      r: u.role,
      row: u.row,
      carry: u.carry,
      t: u.traits,
      it: u.items.map(i => ({ n: i.name, k: i.kind })),
      alt: u.alt
    }))
  };
}

export function toLegacyComps(list = COMPS) {
  return list.map(toLegacyComp);
}

export function toLegacyUnits(list = UNITS) {
  return list.map(u => ({
    n: u.name,
    id: u.ddId,
    c: u.cost,
    t: u.traits,
    ...(u.lum ? { lum: 1 } : {})
  }));
}

export { statsById };
