/**
 * 测试用假平台：接口与 src/platform/douyin.js 完全一致，但什么都不画、不响、不联网。
 * 这样 game.js 的完整流程（含 draw）可以在 Node 里跑单测，真机行为靠 Chrome 验收再补。
 */

function createMockCtx() {
  const calls = [];
  const gradient = { addColorStop() {} };
  const target = {
    calls,
    measureText: (text) => ({ width: String(text).length * 12 }),
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    createPattern: () => ({}),
    getImageData: () => ({ data: [] }),
  };
  const handler = {
    get(obj, prop) {
      if (prop in obj) return obj[prop];
      if (typeof prop === 'string' && /^(fillStyle|strokeStyle|font|lineWidth|globalAlpha|textAlign|textBaseline|lineCap|lineJoin|shadowColor|shadowBlur|shadowOffsetY|globalCompositeOperation)$/.test(prop)) {
        return obj['_' + prop];
      }
      return (...args) => { calls.push([prop, args.length]); };
    },
    set(obj, prop, value) {
      obj['_' + prop] = value;
      return true;
    },
  };
  return new Proxy(target, handler);
}

function createFakePlatform(overrides = {}) {
  const ctx = createMockCtx();
  const store = new Map();
  const touch = {};
  const show = [];
  const hide = [];
  const events = { vibrate: 0, share: [], saveAlbum: [], keepScreenOn: [], shareProvider: null };
  let rafCb = null;
  let rafId = 0;

  const platform = {
    name: 'web',
    isDouyin: false,
    canvas: { width: 0, height: 0 },
    ctx,
    width: 390,
    height: 844,
    dpr: 2,
    safeTop: 47,
    safeBottom: 34,
    capsule: { left: 286, top: 51, width: 96, height: 32, right: 382, bottom: 83 },
    isLowEnd: false,
    deviceScore: -1,
    drawCapsule: false,
    now: () => 0,
    onTouch(handlers) { Object.assign(touch, handlers); },
    onShow(cb) { show.push(cb); },
    onHide(cb) { hide.push(cb); },
    raf(cb) { rafCb = cb; return ++rafId; },
    cancelRaf() { rafCb = null; },
    storageGet(key) { return store.has(key) ? store.get(key) : null; },
    storageSet(key, value) { store.set(key, value); return true; },
    vibrate() { events.vibrate += 1; return true; },
    createAudioContext() { return null; },
    share(payload, cb) { events.share.push(payload); cb && cb(true); },
    onShareRequest(provide) { events.shareProvider = provide; },
    setKeepScreenOn(on) { events.keepScreenOn.push(on); },
    createOffscreenCanvas(w, h) { return { width: w, height: h, getContext: () => createMockCtx() }; },
    saveCanvasToAlbum(off, w, h, cb) { events.saveAlbum.push([w, h]); cb && cb(true); },
    log() {},
    // 测试钩子
    _store: store,
    _events: events,
    _touch: touch,
    _show: show,
    _hide: hide,
    step(ms) { if (rafCb) { const cb = rafCb; rafCb = null; cb(ms); } },
    ...overrides,
  };
  return platform;
}

module.exports = { createFakePlatform, createMockCtx };
