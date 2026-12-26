/**
 * 平台适配层 · 浏览器（本地预览与自动化验收用）。
 * 与 douyin.js 暴露完全相同的接口，所以游戏代码一行都不用改就能在 Chrome 里跑：
 *  - 画布：页面里的 <canvas id="game">，铺满视口，尺寸乘 devicePixelRatio。
 *  - 存储：localStorage（键与真机一致，方便核对跨日/容错逻辑）。
 *  - 声音：浏览器 AudioContext（与 tt.getAudioContext 同为 Web Audio 风格）。
 *  - 震动：navigator.vibrate（桌面无振动，静默）。
 *  - 分享：navigator.share / 剪贴板；保存图片：触发浏览器下载。
 *  - 另外模拟抖音的顶部安全区与右上角胶囊区，让预览和真机布局一致。
 */

const MAX_DPR = 3;

function createWebPlatform(options = {}) {
  const canvas = options.canvas || (globalThis.__CRISPY_WEB__ && globalThis.__CRISPY_WEB__.canvas);
  if (!canvas) throw new Error('web platform 需要一个 <canvas id="game">');
  const ctx = canvas.getContext('2d');

  let width = 0;
  let height = 0;
  let dpr = 1;
  const resizeCbs = [];

  // 模拟抖音宿主：状态栏安全区 + 右上角胶囊（96×32，距右 8）。
  function simulateChrome() {
    const safeTop = 24;
    const capsule = { width: 96, height: 32, top: safeTop + 4, left: width - 8 - 96 };
    capsule.right = capsule.left + capsule.width;
    capsule.bottom = capsule.top + capsule.height;
    return { safeTop, capsule };
  }

  let chrome = { safeTop: 24, capsule: null };

  function applySize() {
    width = Math.max(280, Math.floor(window.innerWidth || 390));
    height = Math.max(480, Math.floor(window.innerHeight || 844));
    dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), MAX_DPR);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    chrome = simulateChrome();
  }

  applySize();
  window.addEventListener('resize', () => {
    applySize();
    for (const cb of resizeCbs) { try { cb(); } catch { /* noop */ } }
  });

  const platform = {
    name: 'web',
    isDouyin: false,
    canvas,
    ctx,
    get width() { return width; },
    get height() { return height; },
    get dpr() { return dpr; },
    get safeTop() { return chrome.safeTop; },
    get safeBottom() { return 0; },
    get capsule() { return chrome.capsule; },
    isLowEnd: false,
    deviceScore: -1,
    drawCapsule: true,
    onResize(cb) { resizeCbs.push(cb); },
    now: () => Date.now(),

    onTouch({ start, move, end, cancel }) {
      const norm = (e) => ({ id: e.pointerId, x: e.clientX, y: e.clientY });
      canvas.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        try { canvas.setPointerCapture(e.pointerId); } catch { /* noop */ }
        start && start([norm(e)]);
      });
      canvas.addEventListener('pointermove', (e) => { move && move([norm(e)]); });
      canvas.addEventListener('pointerup', (e) => {
        try { canvas.releasePointerCapture(e.pointerId); } catch { /* noop */ }
        end && end([norm(e)]);
      });
      canvas.addEventListener('pointercancel', (e) => { cancel && cancel([norm(e)]); });
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    },

    onShow(cb) {
      document.addEventListener('visibilitychange', () => { if (!document.hidden) cb({ query: {} }); });
      window.addEventListener('focus', () => cb({ query: {} }));
    },
    onHide(cb) {
      document.addEventListener('visibilitychange', () => { if (document.hidden) cb(); });
      window.addEventListener('blur', () => cb());
    },

    raf(cb) { return window.requestAnimationFrame(cb); },
    cancelRaf(id) { window.cancelAnimationFrame(id); },

    storageGet(key) {
      try { const v = window.localStorage.getItem(key); return v === null ? null : v; } catch { return null; }
    },
    storageSet(key, value) {
      try { window.localStorage.setItem(key, value); return true; } catch { return false; }
    },

    vibrate(kind) {
      try {
        if (typeof navigator.vibrate !== 'function') return false;
        // Chrome 只允许“用户已经交互过”的页面震动；没交互时调用会在控制台刷告警。
        if (navigator.userActivation && navigator.userActivation.hasBeenActive === false) return false;
        return navigator.vibrate(kind === 'long' ? 46 : 15);
      } catch { return false; }
    },

    createAudioContext() {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        return AC ? new AC() : null;
      } catch { return null; }
    },

    share(payload, cb) {
      const text = `${payload.title || ''}${payload.desc ? `\n${payload.desc}` : ''}`;
      if (navigator.share) {
        navigator.share({ title: payload.title, text }).then(() => cb && cb(true)).catch((err) => cb && cb(false, err));
        return;
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => cb && cb(true)).catch((err) => cb && cb(false, err));
        return;
      }
      cb && cb(false, { errMsg: 'share unavailable' });
    },

    /** 浏览器里没有“右上角更多”，只记住回调，验收时用来核对分享内容。 */
    shareProvider: null,
    onShareRequest(provide) { platform.shareProvider = provide; },

    setKeepScreenOn() { /* 浏览器不需要 */ },

    createOffscreenCanvas(w, h) {
      const off = document.createElement('canvas');
      off.width = w;
      off.height = h;
      return off;
    },

    saveCanvasToAlbum(offCanvas, w, h, cb) {
      try {
        offCanvas.toBlob((blob) => {
          if (!blob) { cb && cb(false, { errMsg: 'toBlob failed' }); return; }
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `cuipininie-crisp-${Date.now()}.png`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 4000);
          cb && cb(true);
        }, 'image/png');
      } catch (err) { cb && cb(false, err); }
    },

    log() {},
  };

  return platform;
}

module.exports = { createWebPlatform, MAX_DPR };
