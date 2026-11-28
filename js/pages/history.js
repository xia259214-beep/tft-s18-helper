/* 云顶助手 · 我的对局（记录 / 汇总 / 复盘） */
import { COMPS } from '../data/comps.js';
import {
  MISTAKE_TAGS, TAG_LABEL,
  loadMatches, addMatch, removeMatch, clearMatches,
  summarize, formatDate
} from '../services/matches.js';
import { storageAvailable } from '../services/storage.js';
import { mountBottomNav } from '../components/bottom-nav.js';

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function toast(msg) {
  const el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('on');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('on'), 2000);
}

/* ---------- 表单初始化 ---------- */
function initForm() {
  const sel = $('mComp');
  const comps = [...COMPS].sort((a, b) => a.seq - b.seq);
  sel.innerHTML = comps.map(c => `<option value="${esc(c.id)}">${esc(c.name)} · ${esc(c.style)}</option>`).join('');

  const stage = $('mStage');
  const opts = ['<option value="">未记录</option>'];
  for (let s = 2; s <= 7; s++) {
    for (let r = 1; r <= 7; r++) opts.push(`<option value="${s}-${r}">${s}-${r}</option>`);
  }
  stage.innerHTML = opts.join('');

  $('mTags').innerHTML = MISTAKE_TAGS.map(t => `
    <label><input type="checkbox" value="${t.k}"><span>${esc(t.label)}</span></label>`).join('');
}

/* ---------- 汇总 ---------- */
function renderSummary() {
  const sum = summarize();
  const box = $('summary');
  if (!sum.total) {
    box.innerHTML = `
      <div class="hstat empty" style="grid-column:1/-1">
        <b style="font-size:15px">还没有记录</b>
        <span>打完一局顺手记 30 秒，攒够 10 局就能看出自己常犯的错</span>
      </div>`;
    return;
  }
  const avg = sum.avg == null ? '—' : sum.avg.toFixed(2);
  box.innerHTML = `
    <div class="hstat gold"><b>${sum.total}</b><span>总场次</span></div>
    <div class="hstat"><b>${avg}</b><span>平均名次</span></div>
    <div class="hstat green"><b>${sum.top4.toFixed(0)}<span class="unit">%</span></b><span>前四率</span></div>
    <div class="hstat blue"><b>${sum.win.toFixed(0)}<span class="unit">%</span></b><span>吃鸡率</span></div>`;
}

/* ---------- 分阵容 ---------- */
function renderByComp(sum) {
  const box = $('byComp');
  if (!box) return;
  const list = sum.byComp.slice(0, 8);
  if (!list.length) { box.innerHTML = ''; return; }
  const max = Math.max(...list.map(x => x.games), 1);
  box.innerHTML = list.map(x => `
    <div class="hcrow">
      <span class="hcname">${esc(x.name)}</span>
      <span class="hcbar"><i style="width:${Math.round(x.games / max * 100)}%"></i></span>
      <span class="hcnum">${x.games} 局 · ${x.avg.toFixed(2)} 名</span>
    </div>`).join('');
}

/* ---------- 最近记录 ---------- */
function renderList() {
  const list = loadMatches();
  const box = $('list');
  $('listCount').textContent = list.length ? `${list.length} 局` : '';
  if (!list.length) {
    box.innerHTML = `<div class="hempty">还没有对局记录。<br>打完一局回来填一下，AI 也能帮你复盘。</div>`;
    return;
  }
  box.innerHTML = list.slice(0, 60).map(m => {
    const cls = m.placement <= 4 ? ' p' + m.placement : '';
    const label = m.placement === 1 ? '鸡' : m.placement <= 4 ? '前四' : '';
    const tags = (m.tags || []).map(t => `<i>${esc(TAG_LABEL[t] || t)}</i>`).join('');
    const meta = [
      m.stageOut ? `淘汰 ${esc(m.stageOut)}` : '',
      m.hpLeft != null ? `血量 ${esc(m.hpLeft)}` : '',
      formatDate(m.playedAt)
    ].filter(Boolean).join(' · ');
    return `
      <div class="hrow">
        <div class="hplace${cls}">${m.placement}${label ? `<small>${label}</small>` : ''}</div>
        <div class="hmain">
          <b>${esc(m.compName || m.compId)}</b>
          <div class="hmeta">${meta}${m.note ? ' · ' + esc(m.note) : ''}</div>
          ${tags ? `<div class="htags">${tags}</div>` : ''}
        </div>
        <button class="hdel" type="button" data-del="${esc(m.id)}" title="删除这条" aria-label="删除这条">✕</button>
      </div>`;
  }).join('');
}

function renderAll() {
  const sum = summarize();
  renderSummary();
  renderList();
  renderByComp(sum);
}

/* ---------- 事件 ---------- */
function bind() {
  $('mForm').addEventListener('submit', e => {
    e.preventDefault();
    const compId = $('mComp').value;
    if (!compId) return toast('先选一套阵容');
    const tags = [...document.querySelectorAll('#mTags input:checked')].map(i => i.value);
    const { ok } = addMatch({
      compId,
      placement: $('mPlace').value,
      stageOut: $('mStage').value,
      hpLeft: $('mHp').value,
      tags,
      note: $('mNote').value.trim()
    });
    if (!ok) return toast('保存失败：浏览器存储不可用');
    $('mNote').value = '';
    $('mHp').value = '';
    document.querySelectorAll('#mTags input').forEach(i => { i.checked = false; });
    renderAll();
    toast('已记录，继续保持');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  $('mClear').addEventListener('click', () => {
    if (!loadMatches().length) return toast('还没有记录');
    if (!confirm('确定清空全部对局记录？此操作不可撤销。')) return;
    clearMatches();
    renderAll();
    toast('已清空');
  });

  $('list').addEventListener('click', e => {
    const btn = e.target.closest('[data-del]');
    if (!btn) return;
    removeMatch(btn.dataset.del);
    renderAll();
    toast('已删除');
  });

  $('jumpForm').addEventListener('click', () => {
    $('formCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
    $('mComp').focus({ preventScroll: true });
  });
}

/* ---------- 启动 ---------- */
initForm();
if (!storageAvailable()) {
  toast('当前浏览器禁用了本地存储，记录无法保存');
}
bind();
renderAll();

mountBottomNav([
  { key: 'guide', label: '作战', icon: '⚔', href: 'board.html#guide' },
  { key: 'lib', label: '阵容', icon: '♟', href: 'board.html#lib' },
  { key: 'stats', label: '数据', icon: '▤', href: 'board.html#stats' },
  { key: 'me', label: '我的', icon: '☰', href: 'history.html' }
], { active: 'me' });
