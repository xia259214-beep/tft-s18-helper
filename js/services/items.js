/* 云顶助手 · 装备分析（旧字段阵容对象）
   用于：装备冲突提示、选秀优先级展示。 */
import { canon, BASE, ITDB } from '../data/items.js';

/** 装备 → 使用它的英雄列表 */
export function collectItemUsage(comp) {
  const map = new Map();
  for (const u of comp.units || []) {
    if (u.syn) continue;
    for (const it of u.it || []) {
      const key = canon(it.n);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(u.n);
    }
  }
  return map;
}

/** 同一成装挂给多个英雄 → 冲突 */
export function itemConflicts(comp) {
  const out = [];
  for (const [name, units] of collectItemUsage(comp)) {
    const uniq = [...new Set(units)];
    if (uniq.length > 1 && (BASE[name] || ITDB[name])) out.push({ name, units: uniq });
  }
  return out;
}

/** 该阵容需要的散件优先级（从成装配方反推） */
export function componentPriority(comp) {
  const count = new Map();
  for (const u of comp.units || []) {
    if (u.syn) continue;
    for (const it of u.it || []) {
      const item = ITDB[canon(it.n)];
      if (!item || !item.r) continue;
      for (const base of item.r) count.set(base, (count.get(base) || 0) + 1);
    }
  }
  return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, n }));
}
