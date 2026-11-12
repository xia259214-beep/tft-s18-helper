/* ============================================================
   云顶助手 · 云端自定义阵容库（board.html 用）
   云端表: tft_comps（公开读 / 本人写，data JSONB 存整个阵容）
   依赖:   auth.js 的 Auth.cloudReady / Auth.user / Auth.onReady
           board.html 的全局 COMPS / ALL18 / initSelector / toast / imgHTML
   合并策略: 云端阵容追加到 COMPS 尾部（id 前缀 c_，不影响本地索引存档）
   ============================================================ */
(function () {
  'use strict';

  const TABLE = 'tft_comps';
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let cloud = null, me = null;
  let mine = [];               // 我的云端行 [{id, data}]
  let picks = [];              // 编辑器已选 [{n,id,c,row,carry,t}]
  let open = false;

  /* ---------- 工具 ---------- */
  function rebuild() {
    try { initSelector(); renderSelector(); } catch (e) { console.warn('rebuild selector', e); }
  }
  function autoTraits(units) {
    const m = {};
    units.forEach(u => (u.t || []).forEach(t => m[t] = (m[t] || 0) + 1));
    const out = [];
    Object.keys(m).sort((a, b) => m[b] - m[a]).forEach(t => {
      if (m[t] >= 2) out.push([t, m[t]]);
    });
    const carry = units.find(u => u.carry);
    if (carry) (carry.t || []).forEach(t => { if (m[t] === 1) out.push([t, 1]); });
    return out;
  }
  function row2comp(row, uid) {
    const d = row.data || {};
    return {
      id: 'c_' + row.id, name: d.name || '自定义阵容', tier: d.tier || 'B',
      style: d.style || '自定义', code: null,
      traits: d.traits && d.traits.length ? d.traits : autoTraits(d.units || []),
      flow: d.flow || '这是棋友自己添加的阵容，还没写运营思路。按棋盘摆位走即可，节奏参考羁绊相近的官方阵容。',
      pos: d.pos || '坦克顶第一排，主 C 沉底角落，功能位站侧翼保护主 C。',
      mistakes: d.mistakes && d.mistakes.length ? d.mistakes : ['这是自定义阵容，暂无官方数据参考'],
      giveUp: d.giveUp || '自定义阵容：核心棋子迟迟不来或血量见底时，及时转官方阵容止损。',
      units: d.units || [],
      _own: !!(uid && row.owner_id === uid), _rid: row.id
    };
  }

  /* ---------- 云端加载与合并 ---------- */
  async function load() {
    cloud = await Auth.cloudReady();
    await new Promise(res => {
      if (Auth.user && Auth.user()) { me = Auth.user(); return res(); }
      if (Auth.onReady) Auth.onReady(u => { me = u; res(); });
      else res();
    });
    const r = await cloud.database.from(TABLE).select('id,owner_id,data').order('id', { ascending: true }).limit(200);
    if (r.error) { console.warn('tft_comps 读取失败', r.error.message); return; }
    const rows = r.data || [];
    mine = rows.filter(x => me && x.owner_id === me.uid);
    let added = 0;
    rows.forEach(row => {
      if (COMPS.some(c => c.id === 'c_' + row.id)) return;
      COMPS.push(row2comp(row, me && me.uid));
      added++;
    });
    if (added) { rebuild(); }
  }

  async function saveCloud(data) {
    const r = await cloud.database.from(TABLE).insert({ owner_id: me.uid, data }).select();
    if (r.error) throw new Error(r.error.message || '保存失败');
    return (r.data || [])[0];
  }
  async function delCloud(rid) {
    const r = await cloud.database.from(TABLE).delete().eq('id', rid);
    if (r.error) throw new Error(r.error.message || '删除失败');
  }

  /* ---------- 编辑器 ---------- */
  function unitChip(u) {
    const picked = picks.some(p => p.n === u.n);
    return `<div class="ccu ${picked ? 'on' : ''}" data-n="${esc(u.n)}" title="${esc(u.n)}｜${u.c}费｜${(u.t || []).join('·')}">${imgHTML(u, 'av')}<span class="ccc${u.c}">${u.c}</span></div>`;
  }
  function renderPick() {
    const box = $('#ccPick');
    if (!box) return;
    box.innerHTML = ALL18.map(unitChip).join('');
    renderChosen();
  }
  function renderChosen() {
    const box = $('#ccChosen');
    if (!box) return;
    $('#ccCnt').textContent = picks.length;
    box.innerHTML = picks.map((p, i) => `
      <div class="cchead${p.row === 1 ? ' back' : ''}" data-i="${i}">
        ${imgHTML(p, 'av')}
        <span class="ccnm">${esc(p.n)}</span>
        ${p.carry ? '<span class="ccstar">⭐</span>' : ''}
        <span class="ccrowbtn" data-act="row" title="点一下切前后排">${p.row === 1 ? '后排' : '前排'}</span>
        <span class="cccarry" data-act="carry" title="设为主C">⭐</span>
        <span class="ccrm" data-act="rm" title="移除">×</span>
      </div>`).join('');
    /* 羁绊预览 */
    const tr = autoTraits(picks);
    $('#ccTraits').innerHTML = tr.length
      ? tr.map(([t, n]) => `<span class="cctt">${esc(t)} ${n}</span>`).join('')
      : '<span style="opacity:.5;font-size:11px">选 3 个以上英雄后自动算羁绊</span>';
  }

  function openEditor() {
    if (!Auth || !Auth.user || !Auth.user()) {
      toast('添加阵容要先登录', '右上角登录或注册，阵容才会存到你的云端账号');
      return;
    }
    open = true;
    picks = [];
    $('#ccName').value = ''; $('#ccStyle').value = ''; $('#ccFlow').value = '';
    $('#ccTier').value = 'B';
    renderPick();
    renderMine();
    $('#ccOverlay').classList.add('on');
    document.body.style.overflow = 'hidden';
  }
  function closeEditor() {
    open = false;
    $('#ccOverlay').classList.remove('on');
    document.body.style.overflow = '';
  }

  function renderMine() {
    const box = $('#ccMine');
    if (!box) return;
    if (!mine.length) {
      box.innerHTML = '<div class="ccmineempty">你还没有添加过阵容。保存后会出现在这里，可随时删除。</div>';
      return;
    }
    box.innerHTML = '<div class="ccminetitle">我添加的阵容（云端）</div>' + mine.map(m => `
      <div class="ccminrow" data-rid="${m.id}">
        <span class="ccmintt">${esc((m.data && m.data.name) || '未命名')}</span>
        <button class="ccmindel" data-del="${m.id}">删除</button>
      </div>`).join('');
  }

  async function doSave() {
    const name = ($('#ccName').value || '').trim();
    if (!name) { toast('先给阵容起个名字', '比如「灵魂莲华阿狸」'); return; }
    if (picks.length < 6) { toast('至少选 6 个英雄', '点下面的英雄头像加进来'); return; }
    if (!picks.some(p => p.carry)) picks[0].carry = 1;
    const btn = $('#ccSave');
    btn.disabled = true; btn.textContent = '保存中…';
    try {
      const data = {
        name,
        tier: $('#ccTier').value || 'B',
        style: ($('#ccStyle').value || '').trim() || '自定义',
        flow: ($('#ccFlow').value || '').trim(),
        traits: autoTraits(picks),
        units: picks.map(p => ({ n: p.n, id: p.id, c: p.c, r: p.carry ? '主 C' : (p.row === 1 ? '后排' : '前排'), row: p.row, carry: p.carry || 0, t: p.t, it: [] }))
      };
      const row = await saveCloud(data);
      const comp = row2comp(row, me.uid);
      COMPS.push(comp);
      mine.push(row);
      rebuild();
      closeEditor();
      toast(`「${comp.name}」已加入阵容库`, '在阵容库最右侧，选它就能上棋盘');
      /* 直接切到新阵容 */
      const idx = COMPS.findIndex(c => c.id === comp.id);
      if (idx >= 0) {
        cur = idx;
        if (!missed[comp.id]) missed[comp.id] = new Set();
        renderSelector(); renderAll();
      }
    } catch (e) {
      toast('保存失败', e.message || '');
    } finally {
      btn.disabled = false; btn.textContent = '保存到云端';
    }
  }

  async function doDel(rid) {
    if (!confirm('确定删除这套阵容吗？所有人都会看不到它。')) return;
    try {
      await delCloud(rid);
      mine = mine.filter(m => m.id !== rid);
      const i = COMPS.findIndex(c => c.id === 'c_' + rid);
      if (i >= 0) {
        COMPS.splice(i, 1);
        if (cur >= COMPS.length) cur = Math.max(0, COMPS.length - 1);
        rebuild(); renderAll();
      }
      renderMine();
      toast('已删除');
    } catch (e) { toast('删除失败', e.message || ''); }
  }

  /* ---------- 事件 ---------- */
  function bind() {
    const btn = document.getElementById('addCompBtn');
    if (btn) btn.addEventListener('click', openEditor);

    const ov = $('#ccOverlay');
    if (!ov) return;

    $('#ccPick').addEventListener('click', e => {
      const el = e.target.closest('.ccu');
      if (!el) return;
      const u = ALL18.find(x => x.n === el.dataset.n);
      if (!u) return;
      const i = picks.findIndex(p => p.n === u.n);
      if (i >= 0) picks.splice(i, 1);
      else if (picks.length >= 10) { toast('最多 10 个英雄', '阵容 8-9 人最常见'); return; }
      else picks.push({ n: u.n, id: u.id, c: u.c, row: u.c <= 3 ? 0 : 1, carry: 0, t: u.t });
      renderPick();
    });
    $('#ccChosen').addEventListener('click', e => {
      const head = e.target.closest('.cchead');
      if (!head) return;
      const i = +head.dataset.i;
      const act = e.target.dataset.act;
      if (act === 'rm') picks.splice(i, 1);
      else if (act === 'row') picks[i].row = picks[i].row === 1 ? 0 : 1;
      else if (act === 'carry') {
        const was = picks[i].carry;
        picks.forEach(p => p.carry = 0);
        picks[i].carry = was ? 0 : 1;
      }
      renderPick();
    });
    $('#ccSave').addEventListener('click', doSave);
    $('#ccCancel').addEventListener('click', closeEditor);
    ov.addEventListener('click', e => { if (e.target === ov) closeEditor(); });
    $('#ccMine').addEventListener('click', e => {
      const d = e.target.closest('[data-del]');
      if (d) doDel(+d.dataset.del);
    });
  }

  /* ---------- 样式 ---------- */
  function injectCSS() {
    if (document.getElementById('ccStyle')) return;
    const st = document.createElement('style');
    st.id = 'ccStyle';
    st.textContent = `
  #addCompBtn{background:rgba(232,176,75,.14); border:1px solid rgba(232,176,75,.45); color:#e8b04b;
    border-radius:7px; padding:5px 11px; font-size:11.5px; cursor:pointer; font-family:inherit; font-weight:700}
  #addCompBtn:hover{background:rgba(232,176,75,.24)}
  #ccOverlay{position:fixed; inset:0; z-index:200; display:none; align-items:flex-start; justify-content:center;
    background:rgba(4,7,13,.78); backdrop-filter:blur(6px); -webkit-backdrop-filter:blur(6px); overflow-y:auto; padding:24px 12px}
  #ccOverlay.on{display:flex}
  .ccbox{width:100%; max-width:680px; background:linear-gradient(165deg,#1b2233,#131926); border:1px solid rgba(232,176,75,.3);
    border-radius:16px; padding:18px; box-shadow:0 24px 70px rgba(0,0,0,.6)}
  .ccbox h3{margin:0 0 12px; font-size:16px; color:#e8b04b}
  .ccrow{display:flex; gap:8px; flex-wrap:wrap; margin-bottom:10px}
  .ccrow input,.ccrow select{background:rgba(255,255,255,.06); border:1px solid rgba(255,255,255,.14); border-radius:9px;
    color:#e6edf6; font-family:inherit; font-size:13px; padding:8px 10px; outline:none}
  .ccrow input:focus{border-color:rgba(232,176,75,.55)}
  #ccName{flex:1; min-width:180px}
  #ccStyle{flex:1; min-width:140px}
  .cclabel{font-size:11.5px; color:#9aa6bc; margin:8px 0 6px}
  #ccPick{display:flex; flex-wrap:wrap; gap:6px; max-height:190px; overflow-y:auto; padding:8px;
    background:rgba(255,255,255,.03); border:1px solid rgba(255,255,255,.09); border-radius:11px}
  .ccu{position:relative; width:44px; height:44px; border-radius:9px; cursor:pointer; overflow:hidden;
    border:2px solid transparent; opacity:.82}
  .ccu.on{border-color:#e8b04b; opacity:1}
  .ccu img{width:100%; height:100%; object-fit:cover; display:block}
  .ccu .ccc1{color:#9aa6bc}.ccu .ccc2{color:#3fbf6f}.ccu .ccc3{color:#3f9fbf}.ccu .ccc4{color:#c05fbf}.ccu .ccc5{color:#e8b04b}
  .ccu span[class^=ccc]{position:absolute; right:1px; bottom:1px; font-size:9.5px; font-weight:800; text-shadow:0 1px 2px #000}
  #ccChosen{display:flex; flex-wrap:wrap; gap:6px; margin-top:10px; min-height:10px}
  .cchead{display:flex; align-items:center; gap:5px; background:rgba(255,255,255,.05); border:1px solid rgba(255,255,255,.14);
    border-radius:9px; padding:3px 7px 3px 3px; font-size:11.5px}
  .cchead img{width:26px; height:26px; border-radius:6px; object-fit:cover}
  .ccnm{color:#dbe4ef}
  .ccstar{font-size:11px}
  .ccrowbtn,.cccarry,.ccrm{cursor:pointer; font-size:10.5px; color:#9aa6bc; padding:2px 4px; border-radius:5px}
  .ccrowbtn{background:rgba(255,255,255,.07)}
  .ccrowbtn:hover{color:#e8b04b}
  .cccarry:hover{filter:brightness(1.3)}
  .ccrm:hover{color:#e5534b}
  .cchead.back .ccrowbtn{color:#7cb1fb}
  .cctraits{display:flex; flex-wrap:wrap; gap:5px; margin-top:9px; min-height:22px}
  .cctt{font-size:10.5px; padding:2px 9px; border-radius:10px; background:rgba(212,165,66,.12);
    border:1px solid rgba(212,165,66,.4); color:#e8b04b}
  #ccFlow{width:100%; min-height:58px; margin-top:10px; resize:vertical; background:rgba(255,255,255,.05);
    border:1px solid rgba(255,255,255,.13); border-radius:10px; color:#e6edf6; font-family:inherit; font-size:12.5px;
    padding:9px 11px; outline:none; box-sizing:border-box}
  #ccFlow:focus{border-color:rgba(232,176,75,.55)}
  .ccbtns{display:flex; gap:10px; margin-top:12px}
  #ccSave{background:#e8b04b; color:#0e1420; border:none; font-weight:800; font-size:13px;
    border-radius:9px; padding:9px 20px; cursor:pointer; font-family:inherit}
  #ccSave:disabled{opacity:.55}
  #ccCancel{background:rgba(255,255,255,.07); color:#c3ccdb; border:1px solid rgba(255,255,255,.15);
    border-radius:9px; padding:9px 16px; cursor:pointer; font-family:inherit}
  #ccMine{margin-top:14px; border-top:1px solid rgba(255,255,255,.08); padding-top:10px}
  .ccminetitle{font-size:11.5px; color:#9aa6bc; margin-bottom:7px}
  .ccminrow{display:flex; align-items:center; gap:8px; padding:5px 0}
  .ccmintt{flex:1; font-size:12.5px; color:#dbe4ef}
  .ccmindel{background:none; border:1px solid rgba(229,83,75,.4); color:#e5534b; font-size:11px;
    border-radius:7px; padding:3px 10px; cursor:pointer; font-family:inherit}
  .ccmineempty{font-size:11.5px; color:#5a6880}`;
    document.head.appendChild(st);
  }

  /* ---------- 启动 ---------- */
  function injectHTML() {
    if (document.getElementById('ccOverlay')) return;
    const div = document.createElement('div');
    div.id = 'ccOverlay';
    div.innerHTML = `
    <div class="ccbox">
      <h3>＋ 添加阵容（云端，所有人可见）</h3>
      <div class="ccrow">
        <input id="ccName" maxlength="20" placeholder="阵容名称（如：灵魂莲华阿狸）">
        <select id="ccTier"><option value="S">S 级</option><option value="A">A 级</option><option value="B" selected>B 级</option><option value="C">C 级</option></select>
        <input id="ccStyle" maxlength="24" placeholder="打法（如：八人口运营）">
      </div>
      <div class="cclabel">点英雄加入 · 已选 <b id="ccCnt">0</b> 个（6-9 个为宜）· 下方标签可切前后排 / 设主C / 移除</div>
      <div id="ccPick"></div>
      <div id="ccChosen"></div>
      <div class="cctraits" id="ccTraits"></div>
      <textarea id="ccFlow" placeholder="运营思路（可不填）：什么时候拉人口、搜什么牌、装备给谁…"></textarea>
      <div class="ccbtns">
        <button id="ccSave" type="button">保存到云端</button>
        <button id="ccCancel" type="button">取消</button>
      </div>
      <div id="ccMine"></div>
    </div>`;
    document.body.appendChild(div);
  }
  function boot() {
    injectHTML();
    injectCSS();
    bind();
    if (window.Auth && Auth.cloudReady) {
      load().catch(e => console.warn('云端阵容库加载失败（本地 file:// 打开属正常）:', e.message || e));
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
