/* 云顶助手 · 对局记录与复盘
   数据先存本地 localStorage（tft_matches_v1），不依赖登录。
   单条结构：{ id, compId, compName, placement, stageOut, hpLeft, goldLeft, tags[], note, playedAt } */
import { COMPS } from '../data/comps.js';
import { readJSON, writeJSON } from './storage.js';

const KEY = 'tft_matches_v1';
const MAX = 500;

export const MISTAKE_TAGS = [
  { k: 'econ', label: '经济/运营' },
  { k: 'item', label: '装备分配' },
  { k: 'position', label: '站位' },
  { k: 'augment', label: '海克斯' },
  { k: 'hp', label: '血量管理' },
  { k: 'roll', label: '搜牌时机' }
];

export const TAG_LABEL = Object.fromEntries(MISTAKE_TAGS.map(t => [t.k, t.label]));

const compById = new Map(COMPS.map(c => [c.id, c]));

export function loadMatches() {
  const list = readJSON(KEY, []);
  if (!Array.isArray(list)) return [];
  return list.filter(m => m && m.compId && Number(m.placement) >= 1 && Number(m.placement) <= 8);
}

export function addMatch(input) {
  const list = loadMatches();
  const comp = compById.get(input.compId);
  const match = {
    id: 'm_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    compId: input.compId,
    compName: comp ? comp.name : (input.compName || ''),
    placement: Math.min(8, Math.max(1, Number(input.placement) || 8)),
    stageOut: input.stageOut || '',
    hpLeft: input.hpLeft === '' || input.hpLeft == null ? null : Math.max(0, Number(input.hpLeft)),
    goldLeft: input.goldLeft === '' || input.goldLeft == null ? null : Math.max(0, Number(input.goldLeft)),
    tags: Array.isArray(input.tags) ? input.tags.filter(t => TAG_LABEL[t]) : [],
    note: (input.note || '').slice(0, 300),
    playedAt: input.playedAt || new Date().toISOString()
  };
  list.unshift(match);
  const ok = writeJSON(KEY, list.slice(0, MAX));
  return { ok, match };
}

export function removeMatch(id) {
  const list = loadMatches().filter(m => m.id !== id);
  return writeJSON(KEY, list);
}

export function clearMatches() {
  return writeJSON(KEY, []);
}

export function summarize(list = loadMatches()) {
  const total = list.length;
  if (!total) {
    return { total: 0, avg: null, top4: null, win: null, byComp: [], last7: [] };
  }
  let sum = 0, top4 = 0, win = 0;
  const byCompMap = new Map();
  const days = new Map();

  for (const m of list) {
    const p = Number(m.placement);
    sum += p;
    if (p <= 4) top4++;
    if (p === 1) win++;

    const key = m.compId;
    const item = byCompMap.get(key) || { compId: key, name: m.compName, games: 0, sum: 0, top4: 0, win: 0 };
    item.games++;
    item.sum += p;
    if (p <= 4) item.top4++;
    if (p === 1) item.win++;
    byCompMap.set(key, item);

    const day = (m.playedAt || '').slice(0, 10);
    if (day) {
      const d = days.get(day) || { day, games: 0, sum: 0, top4: 0 };
      d.games++;
      d.sum += p;
      if (p <= 4) d.top4++;
      days.set(day, d);
    }
  }

  const byComp = [...byCompMap.values()]
    .map(x => ({
      compId: x.compId,
      name: x.name,
      games: x.games,
      avg: x.sum / x.games,
      top4: x.top4 / x.games * 100,
      win: x.win / x.games * 100
    }))
    .sort((a, b) => b.games - a.games || a.avg - b.avg);

  const last7 = [...days.values()]
    .sort((a, b) => a.day.localeCompare(b.day))
    .slice(-7)
    .map(d => ({ day: d.day, games: d.games, avg: d.sum / d.games, top4: d.top4 / d.games * 100 }));

  return {
    total,
    avg: sum / total,
    top4: top4 / total * 100,
    win: win / total * 100,
    byComp,
    last7
  };
}

export function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = n => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
