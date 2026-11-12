/* ============================================================
   云顶助手 · 玩家留言板（patchnote.html 用）
   云端表: tft_comments（评论+回复）/ tft_comment_likes（点赞）
   图片:   云存储 shared/<uid>/comments/*.jpg（登录可见，签名 URL 展示）
   依赖:   auth.js 的 Auth.cloudReady / Auth.user / Auth.onReady
   板块:   「最新」按时间倒序；「最热」按点赞+回复数排序
   ============================================================ */
(function () {

  const T = k => (window.tftT ? window.tftT(k) : k);
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const COMMENTS_TABLE = 'tft_comments';
  const LIKES_TABLE = 'tft_comment_likes';
  const MAX_IMAGES = 4;
  const PAGE_SIZE = 60;

  let cloud = null, me = null, ready = false;
  let all = [], likeMap = {}, myLikes = new Set();
  let tab = 'new';                 // new | hot
  let replyTo = null;              // 回复目标评论 id
  let picked = [];                 // [{file, preview}]
  let imgUrls = {};                // path -> signed url

  function toastMsg(msg, sub) {
    const t = $('#cbToast');
    if (!t) { alert(msg + (sub ? '\n' + sub : '')); return; }
    t.innerHTML = `<b>${esc(msg)}</b>${sub ? `<span style="margin-left:8px;opacity:.75">${esc(sub)}</span>` : ''}`;
    t.classList.add('on');
    clearTimeout(toastMsg._t);
    toastMsg._t = setTimeout(() => t.classList.remove('on'), 2600);
  }
  function timeStr(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    const now = Date.now() - d.getTime();
    if (now < 60e3) return '刚刚';
    if (now < 3600e3) return Math.floor(now / 60e3) + ' 分钟前';
    if (now < 86400e3) return Math.floor(now / 3600e3) + ' 小时前';
    if (now < 7 * 86400e3) return Math.floor(now / 86400e3) + ' 天前';
    return `${d.getMonth() + 1}-${d.getDate()}`;
  }

  /* ---------- 数据 ---------- */
  async function fetchAll() {
    const c1 = await cloud.database.from(COMMENTS_TABLE).select('*').order('created_at', { ascending: false }).limit(PAGE_SIZE);
    if (c1.error) throw new Error(c1.error.message || '评论读取失败');
    all = c1.data || [];
    const c2 = await cloud.database.from(LIKES_TABLE).select('*').limit(2000);
    likeMap = {}; myLikes = new Set();
    (c2.data || []).forEach(l => {
      likeMap[l.comment_id] = (likeMap[l.comment_id] || 0) + 1;
      if (me && l.owner_id === me.uid) myLikes.add(l.comment_id);
    });
    /* 图片签名 URL（批量，1 小时有效） */
    const paths = [];
    all.forEach(c => (c.images || []).forEach(p => paths.push(p)));
    if (paths.length) {
      const s = await cloud.storage.createSignedUrls(paths, 3600);
      if (s && s.data) s.data.forEach(x => { if (x && x.signedUrl) imgUrls[x.path] = x.signedUrl; });
    }
  }

  function repliesOf(id) { return all.filter(c => c.parent_id === id); }
  function likeCount(id) { return likeMap[id] || 0; }

  /* ---------- 图片选择与压缩 ---------- */
  function pickImages() {
    const inp = $('#cbFile');
    inp.value = ''; inp.click();
  }
  function compress(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        const MAX = 1280;
        const s = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
        const cv = document.createElement('canvas');
        cv.width = Math.round(img.naturalWidth * s); cv.height = Math.round(img.naturalHeight * s);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        cv.toBlob(b => b ? res(b) : rej(new Error('图片压缩失败')), 'image/jpeg', 0.82);
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('图片读取失败')); };
      img.src = url;
    });
  }

  async function uploadImages() {
    const urls = [];
    for (const p of picked) {
      const path = `comments/${me.uid}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`;
      const up = await cloud.storage.upload(path, p.blob, { contentType: 'image/jpeg', upsert: false });
      if (up && up.error) throw new Error('图片上传失败：' + (up.error.message || ''));
      urls.push(path);
    }
    return urls;
  }

  /* ---------- 发布 / 点赞 / 删除 ---------- */
  async function publish() {
    if (!ready || !me) { toastMsg('请先登录', '在右上角登录或注册后就能留言'); return; }
    const box = $('#cbInput');
    const text = (box.value || '').trim();
    if (!text && !picked.length) { toastMsg('写点内容再发', '纯图也可以'); return; }
    if (text.length > 500) { toastMsg('太长了', '留言最多 500 字'); return; }
    const btn = $('#cbSend');
    btn.disabled = true; btn.textContent = '发布中…';
    try {
      const images = picked.length ? await uploadImages() : [];
      const row = { owner_id: me.uid, nick: me.nick || '棋友', content: text, images };
      if (replyTo) row.parent_id = replyTo;
      const r = await cloud.database.from(COMMENTS_TABLE).insert(row).select();
      if (r.error) throw new Error(r.error.message || '发布失败');
      box.value = ''; clearPicked();
      replyTo = null;
      await fetchAll(); render();
      toastMsg('发布成功', replyTo ? '' : '');
    } catch (e) {
      toastMsg('发布失败', e.message || '');
    } finally {
      btn.disabled = false; btn.textContent = '发布';
    }
  }

  async function toggleLike(id) {
    if (!ready || !me) { toastMsg('请先登录', '登录后可以点赞'); return; }
    if (myLikes.has(id)) {
      /* 找到自己的点赞行删掉 */
      const q = await cloud.database.from(LIKES_TABLE).select('id').eq('comment_id', id).eq('owner_id', me.uid).limit(1);
      const row = (q.data || [])[0];
      if (row) await cloud.database.from(LIKES_TABLE).delete().eq('id', row.id);
      myLikes.delete(id);
      likeMap[id] = Math.max(0, (likeMap[id] || 0) - 1);
    } else {
      const r = await cloud.database.from(LIKES_TABLE).insert({ comment_id: id, owner_id: me.uid }).select();
      if (r.error) { toastMsg('点赞失败', r.error.message || ''); return; }
      myLikes.add(id);
      likeMap[id] = (likeMap[id] || 0) + 1;
    }
    render();
  }

  async function removeComment(id) {
    if (!confirm('确定删除这条留言吗？')) return;
    const r = await cloud.database.from(COMMENTS_TABLE).delete().eq('id', id).eq('owner_id', me.uid);
    if (r.error) { toastMsg('删除失败', r.error.message || ''); return; }
    await fetchAll(); render();
    toastMsg('已删除');
  }

  /* ---------- 渲染 ---------- */
  function imgHTML(path) {
    const u = imgUrls[path];
    if (!u) return '';
    return `<a class="cbimg" href="${u}" target="_blank" rel="noopener"><img src="${u}" loading="lazy" alt="留言图片"></a>`;
  }
  function oneComment(c, isChild) {
    const mine = me && c.owner_id === me.uid;
    const kids = isChild ? [] : repliesOf(c.id);
    return `
    <div class="cbitem ${isChild ? 'cbchild' : ''}" data-id="${c.id}">
      <div class="cbhead">
        <span class="cbnick">${esc(c.nick || '棋友')}</span>
        <span class="cbtime">${timeStr(c.created_at)}</span>
        ${mine ? `<button class="cbdel" data-del="${c.id}" title="删除">🗑</button>` : ''}
      </div>
      <div class="cbtext">${esc(c.content).replace(/\n/g, '<br>') || '<span style="opacity:.5">（纯图片）</span>'}</div>
      ${(c.images || []).length ? `<div class="cbimgs">${c.images.map(imgHTML).join('')}</div>` : ''}
      <div class="cbact">
        <button class="cblk ${myLikes.has(c.id) ? 'on' : ''}" data-like="${c.id}">❤ ${likeCount(c.id) || ''}</button>
        ${!isChild ? `<button class="cbrp" data-reply="${c.id}">回复${kids.length ? ` (${kids.length})` : ''}</button>` : ''}
      </div>
      ${!isChild && kids.length ? `<div class="cbkids">${kids.map(k => oneComment(k, true)).join('')}</div>` : ''}
    </div>`;
  }
  function render() {
    const list = $('#cbList');
    if (!list) return;
    let roots = all.filter(c => !c.parent_id);
    if (tab === 'hot') {
      roots = roots.slice().sort((a, b) =>
        (likeCount(b.id) + repliesOf(b.id).length * 2) - (likeCount(a.id) + repliesOf(a.id).length * 2));
    } else {
      roots = roots.slice().sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    }
    $('#cbTabNew').classList.toggle('on', tab === 'new');
    $('#cbTabHot').classList.toggle('on', tab === 'hot');
    const cnt = $('#cbCount');
    if (cnt) cnt.textContent = `共 ${all.length} 条`; 
    list.innerHTML = roots.length
      ? roots.map(c => oneComment(c, false)).join('')
      : '<div class="cbempty">还没有留言，坐个沙发？</div>';
    const r = $('#cbReplyTag');
    if (r) r.style.display = replyTo ? 'inline-flex' : 'none';
    if (replyTo) {
      const t = all.find(c => c.id === replyTo);
      if (r) r.textContent = `回复 ${t ? t.nick : ''} ×`;
    }
  }

  function clearPicked() {
    picked.forEach(p => { if (p.preview) URL.revokeObjectURL(p.preview); });
    picked = [];
    renderPicked();
  }
  function renderPicked() {
    const box = $('#cbPick');
    if (!box) return;
    box.innerHTML = picked.map((p, i) => `
      <div class="cbthumb"><img src="${p.preview}"><button data-rmpick="${i}">×</button></div>`).join('');
    box.style.display = picked.length ? 'flex' : 'none';
  }

  /* ---------- 事件 ---------- */
  function bind() {
    $('#cbTabNew').addEventListener('click', () => { tab = 'new'; render(); });
    $('#cbTabHot').addEventListener('click', () => { tab = 'hot'; render(); });
    $('#cbSend').addEventListener('click', publish);
    $('#cbImgBtn').addEventListener('click', pickImages);
    $('#cbFile').addEventListener('change', async e => {
      const files = [...(e.target.files || [])];
      for (const f of files) {
        if (picked.length >= MAX_IMAGES) { toastMsg('最多 4 张图'); break; }
        if (!/^image\//.test(f.type)) continue;
        try {
          const blob = await compress(f);
          picked.push({ blob, preview: URL.createObjectURL(blob) });
        } catch (err) { toastMsg('图片处理失败', err.message); }
      }
      renderPicked();
    });
    $('#cbPick').addEventListener('click', e => {
      const b = e.target.closest('[data-rmpick]');
      if (b) { picked.splice(+b.dataset.rmpick, 1); renderPicked(); }
    });
    $('#cbReplyTag').addEventListener('click', () => { replyTo = null; render(); });
    $('#cbList').addEventListener('click', e => {
      const lk = e.target.closest('[data-like]');
      if (lk) { toggleLike(+lk.dataset.like); return; }
      const rp = e.target.closest('[data-reply]');
      if (rp) { replyTo = +rp.dataset.reply; $('#cbInput').focus(); render(); return; }
      const dl = e.target.closest('[data-del]');
      if (dl) { removeComment(+dl.dataset.del); }
    });
  }

  /* ---------- 启动 ---------- */
  async function boot() {
    const root = $('#cbRoot');
    if (!root) return;
    root.style.display = 'block';
    const status = $('#cbStatus');
    try {
      cloud = await (window.Auth && Auth.cloudReady ? Auth.cloudReady() : Promise.reject(new Error('no auth')));
      await new Promise(res => {
        if (window.Auth && Auth.user && Auth.user()) { me = Auth.user(); return res(); }
        if (window.Auth && Auth.onReady) Auth.onReady(u => { me = u; res(); });
        else res();
      });
      ready = true;
      await fetchAll();
      status.textContent = '';
      render();
      /* 从棋子更新页 / 旧链接带 #guestbook|#cb 进来，加载完滚到留言板 */
      if (/^#(cb|guestbook)/.test(location.hash || '')) {
        setTimeout(() => {
          const r = $('#guestbook') || $('#cbRoot');
          if (r) r.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 120);
      }
    } catch (e) {
      status.innerHTML = '留言板需要登录后使用，点右上角登录/注册即可。<br><span style="opacity:.6">' + esc(e.message || '') + '</span>';
    }
  }

  function injectCSS() {
    if (document.getElementById('cbStyle')) return;
    const st = document.createElement('style');
    st.id = 'cbStyle';
    st.textContent = `
  #cbRoot{display:none; margin-top:22px}
  .cbbar{display:flex; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:10px}
  .cbbar button{background:var(--panel2,#161d2b); border:1px solid rgba(255,255,255,.14); color:var(--dim,#9aa6bc);
    font-size:12.5px; padding:6px 16px; border-radius:16px; cursor:pointer; font-family:inherit}
  .cbbar button.on{color:#0e1420; background:#e8b04b; border-color:#e8b04b; font-weight:700}
  .cbcount{font-size:11px; color:var(--faint,#5a6880); margin-left:auto}
  #cbStatus{font-size:12.5px; color:var(--dim,#9aa6bc); line-height:1.7; padding:10px 0}
  .cbcomposer{background:rgba(255,255,255,.03); border:1px solid rgba(255,255,255,.09); border-radius:14px; padding:12px}
  #cbInput{width:100%; min-height:74px; resize:vertical; background:rgba(255,255,255,.05); border:1px solid rgba(255,255,255,.13);
    border-radius:10px; color:#e6edf6; font-family:inherit; font-size:13px; padding:10px 12px; outline:none; box-sizing:border-box}
  #cbInput:focus{border-color:rgba(232,176,75,.55)}
  #cbInput::placeholder{color:#5a6880}
  .cbtools{display:flex; align-items:center; gap:10px; margin-top:9px; flex-wrap:wrap}
  .cbtools button{background:rgba(255,255,255,.06); border:1px solid rgba(255,255,255,.13); color:#c3ccdb;
    font-size:12px; padding:5px 12px; border-radius:9px; cursor:pointer; font-family:inherit}
  .cbtools button:hover{border-color:rgba(232,176,75,.5); color:#e8b04b}
  #cbSend{background:#e8b04b !important; color:#0e1420 !important; border-color:#e8b04b !important; font-weight:700; padding:6px 20px !important}
  #cbSend:disabled{opacity:.55}
  #cbReplyTag{display:none; align-items:center; font-size:11.5px; color:#e8b04b; background:rgba(232,176,75,.12);
    border:1px solid rgba(232,176,75,.4); border-radius:9px; padding:3px 9px; cursor:pointer}
  #cbPick{display:none; gap:8px; margin-top:9px; flex-wrap:wrap}
  .cbthumb{position:relative; width:64px; height:64px; border-radius:9px; overflow:hidden; border:1px solid rgba(255,255,255,.2)}
  .cbthumb img{width:100%; height:100%; object-fit:cover}
  .cbthumb button{position:absolute; top:2px; right:2px; width:18px; height:18px; border-radius:50%; border:none;
    background:rgba(0,0,0,.65); color:#fff; font-size:11px; cursor:pointer; line-height:1}
  .cbempty{font-size:12.5px; color:var(--faint,#5a6880); padding:22px 0; text-align:center}
  .cbitem{background:rgba(255,255,255,.03); border:1px solid rgba(255,255,255,.08); border-radius:13px; padding:11px 13px; margin-bottom:9px}
  .cbchild{margin:9px 0 0 16px; background:rgba(255,255,255,.02)}
  .cbhead{display:flex; align-items:baseline; gap:8px}
  .cbnick{font-size:12.5px; color:#e8b04b; font-weight:600}
  .cbtime{font-size:10.5px; color:var(--faint,#5a6880)}
  .cbdel{margin-left:auto; background:none; border:none; cursor:pointer; font-size:12px; opacity:.5}
  .cbdel:hover{opacity:1}
  .cbtext{font-size:13px; color:#dbe4ef; line-height:1.7; margin-top:5px; word-break:break-word}
  .cbimgs{display:flex; gap:7px; flex-wrap:wrap; margin-top:8px}
  .cbimg{display:block}
  .cbimg img{width:112px; height:112px; object-fit:cover; border-radius:9px; border:1px solid rgba(255,255,255,.14); display:block}
  .cbact{display:flex; gap:12px; margin-top:8px}
  .cbact button{background:none; border:none; color:var(--dim,#9aa6bc); font-size:12px; cursor:pointer; font-family:inherit; padding:0}
  .cbact button:hover{color:#e8b04b}
  .cblk.on{color:#e8b04b; font-weight:700}
  .cbkids{margin-top:4px}
  #cbToast{position:fixed; top:14px; left:50%; transform:translate(-50%,-140%); z-index:99;
    background:linear-gradient(160deg,#243147,#182133); border:1px solid rgba(232,176,75,.4); border-radius:11px;
    padding:10px 16px; font-size:12.5px; color:#dbe4ef; box-shadow:0 10px 34px rgba(0,0,0,.55);
    transition:transform .3s cubic-bezier(.2,.9,.3,1.2); max-width:88vw}
  #cbToast.on{transform:translate(-50%,0)}
  #cbToast b{color:#e8b04b}
  @media (max-width:520px){ .cbimg img{width:96px; height:96px} }`;
    document.head.appendChild(st);
  }

  document.addEventListener('DOMContentLoaded', () => {
    injectCSS();
    bind();
    boot();
  });
})();
