/**
 * 平台适配层 · 抖音小游戏（tt API）。
 * 这是唯一直接碰 tt.* 的文件：游戏逻辑只认这里暴露的接口，换平台只换这一层。
 *
 * 关键差异（对照微信/浏览器）：
 *  - 没有 DOM / window：画布用 tt.createCanvas()（首次调用是上屏画布），尺寸要自己乘 pixelRatio。
 *  - 没有 navigator / localStorage：存储走 tt.getStorageSync / tt.setStorageSync。
 *  - 没有 navigator.vibrate：震动只有 tt.vibrateShort()（安卓 30ms、iOS 15ms，不能指定时长）与 tt.vibrateLong()。
 *  - 没有 AudioContext 构造器：用 tt.getAudioContext()（基础库 1.34.0+，W3C Web Audio 风格）。
 *  - 分享图片不由前端传：分享内容由后台「分享配置」决定，tt.shareAppMessage 只收 title / desc / query / templateId。
 *  - 分享卡要落地只能 canvas.toTempFilePath → tt.saveImageToPhotosAlbum（需要相册授权）。
 */

const MAX_DPR = 3;

function createDouyinPlatform(tt, options = {}) {
  const sys = safeCall(() => tt.getSystemInfoSync(), {}) || {};
  const width = Number(sys.windowWidth) || 375;
  const height = Number(sys.windowHeight) || 667;
  const dpr = Math.min(Math.max(Number(sys.pixelRatio) || 2, 1), MAX_DPR);

  // 首次 tt.createCanvas() 返回上屏画布（与屏幕等宽等高）；之后调用才是离屏画布。
  const canvas = tt.createCanvas();
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext('2d');

  const safe = sys.safeArea && typeof sys.safeArea === 'object' ? sys.safeArea : null;
  const safeTop = safe && Number.isFinite(safe.top) ? Math.max(0, safe.top) : fallbackTop(sys);
  const safeBottom = safe && Number.isFinite(safe.bottom) ? Math.max(0, height - safe.bottom) : 0;

  const capsule = readCapsule(tt, width);
  const score = sys.deviceScore && typeof sys.deviceScore === 'object' ? Number(sys.deviceScore.overall) : -1;

  const handlers = { show: [], hide: [] };
  let listenersBound = false;

  function bindListeners() {
    if (listenersBound) return;
    listenersBound = true;
    if (typeof tt.onShow === 'function') tt.onShow((res) => emit(handlers.show, res));
    if (typeof tt.onHide === 'function') tt.onHide(() => emit(handlers.hide));
    if (typeof tt.onError === 'function') {
      tt.onError((err) => options.onError && options.onError(err));
    }
    if (typeof tt.onMemoryWarning === 'function') {
      tt.onMemoryWarning((res) => options.onMemoryWarning && options.onMemoryWarning(res));
    }
  }

  return {
    name: 'douyin',
    isDouyin: true,
    canvas,
    ctx,
    width,
    height,
    dpr,
    safeTop,
    safeBottom,
    capsule,
    // 低端机：deviceScore.overall ∈ (0, 7.30)；-1 表示拿不到分数，按中端处理。
    isLowEnd: score > 0 && score < 7.3,
    deviceScore: score,
    // 浏览器预览时才画一个胶囊占位；真机由宿主画，游戏只避让。
    drawCapsule: false,
    now: () => Date.now(),

    onTouch({ start, move, end, cancel }) {
      if (start && typeof tt.onTouchStart === 'function') tt.onTouchStart((e) => start(points(e.changedTouches || e.touches)));
      if (move && typeof tt.onTouchMove === 'function') tt.onTouchMove((e) => move(points(e.touches || e.changedTouches)));
      if (end && typeof tt.onTouchEnd === 'function') tt.onTouchEnd((e) => end(points(e.changedTouches || e.touches)));
      if (cancel && typeof tt.onTouchCancel === 'function') tt.onTouchCancel((e) => cancel(points(e.touches || e.changedTouches)));
    },

    onShow(cb) { bindListeners(); handlers.show.push(cb); },
    onHide(cb) { bindListeners(); handlers.hide.push(cb); },

    raf(cb) {
      if (typeof requestAnimationFrame === 'function') return requestAnimationFrame(cb);
      return setTimeout(() => cb(Date.now()), 16); // 极端情况下退回定时器，保证画面照样动
    },
    cancelRaf(id) {
      if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(id);
      else clearTimeout(id);
    },

    storageGet(key) {
      try {
        const value = tt.getStorageSync(key);
        return value === '' || value === undefined ? null : value;
      } catch { return null; }
    },
    storageSet(key, value) {
      try { tt.setStorageSync(key, value); return true; } catch { return false; }
    },

    /** 轻/重两档：tt.vibrateShort 时长由系统定（安卓 30ms / iOS 15ms），不接受 duration。 */
    vibrate(kind) {
      try {
        if (kind === 'long' && typeof tt.vibrateLong === 'function') { tt.vibrateLong({ fail() {} }); return true; }
        if (typeof tt.vibrateShort === 'function') { tt.vibrateShort({ fail() {} }); return true; }
      } catch { /* 震动只是锦上添花 */ }
      return false;
    },

    /** tt.getAudioContext()：基础库 1.34.0+。拿不到就静默无声，玩法不受影响。 */
    createAudioContext() {
      try {
        if (typeof tt.getAudioContext !== 'function') return null;
        return tt.getAudioContext();
      } catch { return null; }
    },

    share(payload, cb) {
      try {
        if (typeof tt.shareAppMessage !== 'function') { cb && cb(false); return; }
        const opts = { title: payload.title, desc: payload.desc, query: payload.query || '' };
        if (payload.templateId) opts.templateId = payload.templateId;
        opts.success = () => cb && cb(true);
        opts.fail = (err) => cb && cb(false, err);
        tt.shareAppMessage(opts);
        // 部分宿主没有回调：给一个兜底超时，避免按钮一直“按下去”。
        setTimeout(() => cb && cb(false, { errMsg: 'timeout' }), 4000);
      } catch (err) { cb && cb(false, err); }
    },

    onShareRequest(provide) {
      try {
        if (typeof tt.onShareAppMessage === 'function') {
          tt.onShareAppMessage((res) => {
            const content = provide(res);
            return { title: content.title, desc: content.desc, query: content.query || '' };
          });
        }
        if (typeof tt.showShareMenu === 'function') tt.showShareMenu({ fail() {} });
      } catch { /* 菜单分享不可用不影响游戏 */ }
    },

    setKeepScreenOn(on) {
      try { if (typeof tt.setKeepScreenOn === 'function') tt.setKeepScreenOn({ keepScreenOn: !!on, fail() {} }); } catch { /* noop */ }
    },

    /** 离屏画布：分享卡用（第二次及以后调用 tt.createCanvas() 得到的是离屏画布）。 */
    createOffscreenCanvas(w, h) {
      try {
        const off = tt.createCanvas();
        off.width = w;
        off.height = h;
        return off;
      } catch { return null; }
    },

    /** 把离屏画布存成手机相册图片。失败（用户拒绝授权 / 不支持）回调 false。 */
    saveCanvasToAlbum(offCanvas, w, h, cb) {
      const done = (ok, err) => cb && cb(ok, err);
      try {
        if (!offCanvas || typeof offCanvas.toTempFilePath !== 'function') { done(false, { errMsg: 'no toTempFilePath' }); return; }
        offCanvas.toTempFilePath({
          x: 0, y: 0, width: w, height: h, destWidth: w, destHeight: h, fileType: 'png',
          success(res) {
            // 文档里回调字段写的是 toTempFilePath，官方示例用的是 tempFilePath，两个都接。
            const file = res && (res.tempFilePath || res.toTempFilePath);
            if (!file) { done(false, { errMsg: 'no tempFilePath' }); return; }
            if (typeof tt.saveImageToPhotosAlbum !== 'function') { done(false, { errMsg: 'no album api' }); return; }
            tt.saveImageToPhotosAlbum({
              filePath: file,
              success: () => done(true),
              fail: (err) => done(false, err),
            });
          },
          fail: (err) => done(false, err),
        });
      } catch (err) { done(false, err); }
    },

    log(...args) {
      if (options.debug) console.log('[脆皮捏捏]', ...args);
    },
  };
}

function safeCall(fn, fallback) {
  try { const v = fn(); return v === undefined ? fallback : v; } catch { return fallback; }
}

function fallbackTop(sys) {
  // 拿不到 safeArea 时按平台粗估：iOS 刘海机约 44，安卓约 24。
  if (sys && sys.platform === 'ios') return 44;
  return 24;
}

function readCapsule(tt, width) {
  try {
    if (typeof tt.getMenuButtonLayout !== 'function') return null;
    const r = tt.getMenuButtonLayout();
    if (!r || !Number.isFinite(r.left) || !Number.isFinite(r.top) || !Number.isFinite(r.width)) return null;
    return { left: r.left, top: r.top, width: r.width, height: r.height, right: r.left + r.width, bottom: r.top + r.height };
  } catch { return null; }
}

function points(list) {
  const out = [];
  if (!list || !list.length) return out;
  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    if (!t) continue;
    out.push({
      id: t.identifier !== undefined ? t.identifier : (t.id !== undefined ? t.id : i),
      x: Number(t.clientX !== undefined ? t.clientX : t.pageX) || 0,
      y: Number(t.clientY !== undefined ? t.clientY : t.pageY) || 0,
    });
  }
  return out;
}

function emit(list, payload) {
  for (let i = 0; i < list.length; i++) {
    try { list[i](payload); } catch (err) { /* 单个监听器出错不能拖垮游戏 */ }
  }
}

module.exports = { createDouyinPlatform, MAX_DPR };
