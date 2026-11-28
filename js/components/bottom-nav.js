/* 云顶助手 · 底部导航（手机）
   用法：mountBottomNav([{key,label,icon,tab|href}])
   tab 项切换同页 tab；href 项跳转页面（自动补分享码）。 */
import { SHARECODE } from '../core/config.js';

function withShare(page) {
  if (/[?&]sharecode=/.test(page)) return page;
  const hi = page.indexOf('#');
  const hash = hi >= 0 ? page.slice(hi) : '';
  const path = hi >= 0 ? page.slice(0, hi) : page;
  return path + (path.includes('?') ? '&' : '?') + 'sharecode=' + encodeURIComponent(SHARECODE) + hash;
}

export function mountBottomNav(items, opts = {}) {
  if (!items || !items.length) return null;
  if (document.querySelector('.bnav')) return document.querySelector('.bnav');

  const nav = document.createElement('nav');
  nav.className = 'bnav';
  nav.style.setProperty('--bnav-n', String(items.length));
  nav.setAttribute('aria-label', '主导航');

  const buttons = items.map(item => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.key = item.key;
    b.innerHTML = `<i aria-hidden="true">${item.icon || ''}</i><span>${item.label}</span>`;
    b.addEventListener('click', () => {
      if (item.tab) {
        const tabBtn = document.querySelector(`.tabs button[data-tab="${item.tab}"]`);
        if (tabBtn) tabBtn.click();
        setActive(item.key);
      } else if (item.href) {
        location.href = withShare(item.href);
      }
    });
    nav.appendChild(b);
    return b;
  });

  document.body.appendChild(nav);
  document.body.classList.add('has-bnav');

  function setActive(key) {
    for (const b of buttons) b.classList.toggle('on', b.dataset.key === key);
  }

  function syncFromTabs() {
    const on = document.querySelector('.tabs button.on');
    if (!on) return;
    const item = items.find(i => i.tab === on.dataset.tab);
    if (item) setActive(item.key);
  }

  const tabs = document.querySelector('.tabs');
  if (tabs) tabs.addEventListener('click', e => {
    if (e.target.closest('button')) setTimeout(syncFromTabs, 0);
  });

  if (opts.active) setActive(opts.active);
  else syncFromTabs();

  return nav;
}
