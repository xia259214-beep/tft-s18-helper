/* 云顶助手 · 更新监察与 Service Worker 生命周期 */
(function () {
  'use strict';

  var BUILD_KEY = 'tft_release_build';
  var SNAPSHOT_KEY = 'tft_release_snapshot';
  var CHECK_KEY = 'tft_release_checked_at';
  var LOG_KEY = 'tft_monitor_events';
  var CHECK_INTERVAL = 30 * 60 * 1000;
  var secure = location.protocol === 'https:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var hadController = !!(navigator.serviceWorker && navigator.serviceWorker.controller);
  var swPromise = null;
  var state = {
    release: readJson(SNAPSHOT_KEY, null),
    pending: null,
    registration: null,
    checking: false,
    applying: false,
    remote: false,
    error: null,
    sw: 'pending',
    swError: null,
    lastCheck: Number(readStorage(CHECK_KEY) || 0)
  };

  function readStorage(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function writeStorage(key, value) {
    try { localStorage.setItem(key, value); } catch (e) {}
  }
  function readJson(key, fallback) {
    try { return JSON.parse(readStorage(key) || '') || fallback; } catch (e) { return fallback; }
  }
  function record(type, error) {
    var events = readJson(LOG_KEY, []);
    if (!Array.isArray(events)) events = [];
    events.unshift({ type: type, message: String(error && error.message || error), at: new Date().toISOString() });
    writeStorage(LOG_KEY, JSON.stringify(events.slice(0, 8)));
  }
  function el(id) { return document.getElementById(id); }
  function text(id, value) { var node = el(id); if (node) node.textContent = value; }
  function formatTime(value) {
    if (!value) return '—';
    var date = new Date(value);
    if (isNaN(date.getTime())) return '—';
    return date.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  }
  function deviceName() {
    var ua = navigator.userAgent || '';
    var name = /MicroMessenger/i.test(ua) ? '微信内置浏览器' :
      /iPhone|iPad|iPod/i.test(ua) ? 'iPhone / iPad' :
      /Android/i.test(ua) ? 'Android' :
      /Windows/i.test(ua) ? 'Windows' :
      /Mac OS X/i.test(ua) ? 'macOS' : '当前浏览器';
    var standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    return name + (standalone ? ' · 已安装' : ' · 浏览器');
  }
  function swLabel() {
    if (!('serviceWorker' in navigator)) return '浏览器不支持离线';
    if (!secure) return '本地预览不启用';
    if (state.sw === 'ready') return '已启用 · 自动检查';
    if (state.sw === 'installing') return '正在准备新版本';
    if (state.sw === 'error') return '异常 · 点检查重试';
    return '正在启动';
  }
  function render() {
    var r = state.release || {};
    var counts = r.counts || {};
    var degraded = r.status === 'degraded';
    var running = r.status === 'running';
    var tone = 'ok';
    var title = '正在读取系统状态';
    var detail = '首次核查会确认发布版本与数据日期。';

    if (state.applying) {
      tone = 'checking'; title = '正在应用新版本'; detail = '即将刷新，已保留的阵容与账号数据不受影响。';
    } else if (state.error) {
      tone = 'warn'; title = navigator.onLine ? '本次检查未完成' : '当前处于离线状态'; detail = state.error;
    } else if (degraded) {
      var rolledBack = !r.lastRun || r.lastRun.rolledBack !== false;
      tone = 'warn'; title = rolledBack ? '更新失败，已回滚到可用版本' : '更新失败，回滚未完成';
      detail = (r.lastRun && r.lastRun.error) || (rolledBack ? '当前内容仍可使用，请稍后重新检查。' : '请查看运行记录并处理回滚异常。');
    } else if (state.pending) {
      tone = 'warn'; title = '发现新版本'; detail = '点击“应用更新”完成切换，未发布留言不会被自动打断。';
    } else if (running) {
      tone = 'checking'; title = '远端正在更新'; detail = '当前版本继续可用，完成后再次检查即可。';
    } else if (!navigator.onLine) {
      tone = 'warn'; title = '离线运行中'; detail = '显示最近一次保存的发布状态，联网后会自动复查。';
    } else if (state.checking) {
      tone = 'checking'; title = '正在检查更新'; detail = '核查发布状态、离线引擎与网络连接。';
    } else if (state.remote) {
      title = '运行正常 · 已是最新'; detail = '自动监察已开启，回到页面或恢复联网时会重新检查。';
    } else {
      title = '已载入本地状态'; detail = '等待首次联网核查。';
    }

    var status = el('sysState');
    if (status) status.dataset.state = tone;
    text('sysStateTitle', title);
    text('sysStateDetail', detail);
    text('sysPatch', r.patch ? 'Patch ' + r.patch + ' · ' + (r.dataUpdated || '日期待定') : '等待发布状态');
    text('sysCounts', counts.compositions ? counts.compositions + ' 套阵容 · ' + counts.units + ' 弈子' : '—');
    text('sysNetwork', navigator.onLine ? '在线 · 自动复查' : '离线 · 使用缓存');
    text('sysDevice', deviceName());
    text('sysSW', swLabel());
    text('sysBuild', r.build ? '版本 ' + r.build + ' · 构建 ' + formatTime(r.builtAt) : '发布版本待确认');
    text('sysChecked', '最近检查 ' + formatTime(state.lastCheck));

    text('installDevice', deviceName());
    text('installNetwork', navigator.onLine ? '网络在线' : '当前离线');
    text('installSW', swLabel());
    text('installData', r.patch ? '统计 Patch ' + r.patch + ' · ' + r.dataUpdated : '正在读取数据版本');

    var error = state.error || (degraded && r.lastError && r.lastError.message);
    var errorNode = el('sysError');
    if (errorNode) {
      errorNode.hidden = !error;
      errorNode.textContent = error ? '监察记录：' + error : '';
    }
    var button = el('sysCheck');
    if (button) {
      button.disabled = state.checking || state.applying;
      button.textContent = state.applying ? '正在应用…' : state.pending ? '应用更新' : state.checking ? '检查中…' : '检查更新';
    }
  }

  function watchRegistration(registration) {
    if (!registration) return;
    state.registration = registration;
    state.sw = registration.installing ? 'installing' : 'ready';
    registration.addEventListener('updatefound', function () {
      var worker = registration.installing;
      if (!worker) return;
      state.sw = 'installing';
      render();
      worker.addEventListener('statechange', function () {
        if (worker.state === 'activated' || worker.state === 'installed') {
          state.sw = 'ready';
          render();
        }
      });
    });
  }
  function register() {
    if (!('serviceWorker' in navigator) || !secure) {
      state.sw = 'unsupported';
      render();
      return Promise.resolve(null);
    }
    if (swPromise) return swPromise;
    swPromise = navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (registration) {
      watchRegistration(registration);
      render();
      return registration;
    }).catch(function (error) {
      state.sw = 'error';
      state.swError = error.message;
      swPromise = null;
      record('service-worker', error);
      render();
      return null;
    });
    window.TFT_SW_REGISTER = swPromise;
    return swPromise;
  }

  function fetchRelease() {
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, 12000) : null;
    return fetch('release.json?check=' + Date.now(), {
      cache: 'no-store',
      credentials: 'same-origin',
      signal: controller ? controller.signal : undefined
    }).then(function (response) {
      if (!response.ok) throw new Error('发布状态 HTTP ' + response.status);
      return response.json();
    }).then(function (release) {
      if (!release || typeof release.build !== 'string') throw new Error('发布状态格式不完整');
      return release;
    }).then(function (release) {
      if (timer) clearTimeout(timer);
      return release;
    }, function (error) {
      if (timer) clearTimeout(timer);
      throw error;
    });
  }

  function check(manual) {
    if (manual && state.pending) return applyUpdate();
    if (state.checking || state.applying) return Promise.resolve();
    state.checking = true;
    state.error = null;
    render();

    var swCheck = register().then(function (registration) {
      if (!registration) return null;
      return registration.update().catch(function (error) {
        state.sw = 'error';
        state.swError = error.message;
        record('worker-update', error);
        return null;
      });
    });

    return Promise.all([fetchRelease(), swCheck]).then(function (results) {
      var release = results[0];
      state.release = release;
      state.remote = true;
      writeStorage(SNAPSHOT_KEY, JSON.stringify(release));
      var baseline = readStorage(BUILD_KEY);
      if (!baseline && release.build) {
        writeStorage(BUILD_KEY, release.build);
        baseline = release.build;
      }
      state.pending = baseline && release.build !== baseline ? release : null;
    }).catch(function (error) {
      state.error = (navigator.onLine ? '无法读取最新发布状态' : '网络不可用，已保留最近状态') + '：' + error.message;
      record('release-check', error);
    }).then(function () {
      state.checking = false;
      state.lastCheck = Date.now();
      writeStorage(CHECK_KEY, String(state.lastCheck));
      render();
    });
  }

  function applyUpdate() {
    if (!state.pending || state.applying) return Promise.resolve();
    state.applying = true;
    writeStorage(BUILD_KEY, state.pending.build);
    render();
    return register().then(function (registration) {
      if (!registration) { location.reload(); return; }
      return registration.update().catch(function (error) { record('apply-update', error); }).then(function () {
        if (registration.waiting) registration.waiting.postMessage({ type: 'SKIP_WAITING' });
        setTimeout(function () { location.reload(); }, 600);
      });
    });
  }

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (state.applying || !hadController) return;
      if (state.pending) writeStorage(BUILD_KEY, state.pending.build);
      var input = el('cbInput');
      if (input && input.value.trim()) {
        state.pending = state.pending || state.release;
        state.error = '新版本已就绪。为避免丢失未发布留言，请发布后点击“应用更新”。';
        render();
        return;
      }
      state.applying = true;
      location.reload();
    });
  }

  window.TFTUpdate = {
    check: check,
    register: register,
    diagnostics: function () { return readJson(LOG_KEY, []); }
  };
  window.TFT_SW_REGISTER = register();

  var checkButton = el('sysCheck');
  if (checkButton) checkButton.addEventListener('click', function () { check(true); });
  var feedback = el('sysFeedback');
  if (feedback) feedback.addEventListener('click', function () {
    var input = el('cbInput');
    if (!input) return;
    if (!input.value.trim()) {
      input.value = '【数据纠错】阵容 / 分段 / 正确数据：';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    setTimeout(function () { input.focus(); }, 350);
  });
  window.addEventListener('online', function () { render(); check(false); });
  window.addEventListener('offline', render);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && Date.now() - state.lastCheck > CHECK_INTERVAL) check(false);
  });
  setInterval(function () { if (!document.hidden) check(false); }, CHECK_INTERVAL);
  render();
  check(false);
})();
