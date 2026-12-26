/**
 * 抖音适配层单测：造一个假的 tt 全局（只实现文档里列出的方法），
 * 走 src/platform/douyin.js → game.js 的真实路径，验证：
 *  - 上屏画布按 pixelRatio 放大；安全区 / 胶囊从系统信息读；
 *  - 触摸事件（touches / changedTouches）能驱动加压、碎裂、计数；
 *  - 存档写进 tt.setStorageSync；刷新（重建游戏）后读回；
 *  - tt.vibrateShort 被调用；tt.shareAppMessage / onShareAppMessage 的入参形状正确；
 *  - 分享卡 toTempFilePath（两种回调字段）→ saveImageToPhotosAlbum 链路；
 *  - tt.getAudioContext 拿不到时静默；拿到时只用最小交集（不碰 createBiquadFilter）。
 * 真机/开发者工具里的行为仍以「提审清单」里的手测为准。
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createDouyinPlatform } = require('../src/platform/douyin.js');
const { createGame } = require('../src/game.js');
const { createMockCtx } = require('./fake-platform.js');

function createFakeTt(overrides = {}) {
  const store = new Map();
  const handlers = {};
  const calls = { vibrateShort: 0, vibrateLong: 0, share: [], album: [], keepScreenOn: [], tempFile: [] };
  const canvas = { width: 0, height: 0, getContext: () => createMockCtx() };
  let offscreenCount = 0;

  const audioStats = { osc: 0, gain: 0, buffer: 0, bufferSource: 0, biquad: 0 };

  const tt = {
    createCanvas() {
      offscreenCount += 1;
      if (offscreenCount === 1) return canvas;
      return {
        width: 0, height: 0,
        getContext: () => createMockCtx(),
        toTempFilePath(opts) {
          calls.tempFile.push(opts);
          // 两种字段名都测：文档表格写 toTempFilePath，示例写 tempFilePath
          opts.success && opts.success({ tempFilePath: 'ttfile://tmp/card-1.png', toTempFilePath: 'ttfile://tmp/card-1.png' });
        },
      };
    },
    getSystemInfoSync: () => ({
      windowWidth: 390, windowHeight: 844, pixelRatio: 3, platform: 'ios', appName: 'Douyin',
      safeArea: { left: 0, right: 390, top: 47, bottom: 810, width: 390, height: 763 },
      deviceScore: { overall: 8.9, cpu: 9, gpu: 8.5, memory: 8.5 },
    }),
    getMenuButtonLayout: () => ({ width: 96, height: 32, top: 51, bottom: 83, left: 286, right: 382 }),
    onTouchStart: (cb) => { handlers.touchStart = cb; },
    onTouchMove: (cb) => { handlers.touchMove = cb; },
    onTouchEnd: (cb) => { handlers.touchEnd = cb; },
    onTouchCancel: (cb) => { handlers.touchCancel = cb; },
    onShow: (cb) => { handlers.show = cb; },
    onHide: (cb) => { handlers.hide = cb; },
    onError: (cb) => { handlers.error = cb; },
    onMemoryWarning: (cb) => { handlers.memory = cb; },
    getStorageSync: (k) => (store.has(k) ? store.get(k) : ''),
    setStorageSync: (k, v) => { store.set(k, v); },
    vibrateShort: (o) => { calls.vibrateShort += 1; o && o.success && o.success({}); },
    vibrateLong: (o) => { calls.vibrateLong += 1; o && o.success && o.success({}); },
    getAudioContext: () => ({
      currentTime: 0, sampleRate: 44100, state: 'running', destination: {},
      createGain: () => { audioStats.gain += 1; return { connect() {}, disconnect() {}, gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} } }; },
      createOscillator: () => { audioStats.osc += 1; return { connect() {}, disconnect() {}, start() {}, stop() {}, frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} } }; },
      createBuffer: () => { audioStats.buffer += 1; return { getChannelData: () => new Float32Array(512) }; },
      createBufferSource: () => { audioStats.bufferSource += 1; return { connect() {}, disconnect() {}, start() {}, stop() {}, buffer: null }; },
      createBiquadFilter: () => { audioStats.biquad += 1; return {}; },
      resume: () => {},
    }),
    shareAppMessage: (opts) => { calls.share.push(opts); opts.success && opts.success({}); },
    onShareAppMessage: (cb) => { handlers.shareRequest = cb; },
    showShareMenu: (o) => { o && o.success && o.success({}); },
    setKeepScreenOn: (o) => { calls.keepScreenOn.push(o.keepScreenOn); },
    saveImageToPhotosAlbum: (o) => { calls.album.push(o.filePath); o.success && o.success({}); },
    ...overrides,
  };
  return { tt, store, handlers, calls, canvas, audioStats };
}

function touchEvent(x, y, id = 1) {
  const t = { identifier: id, clientX: x, clientY: y };
  return { touches: [t], changedTouches: [t], timeStamp: 0 };
}

function boot(fake, t) {
  const platform = createDouyinPlatform(fake.tt, {});
  const game = createGame({ platform, config: { gameName: '脆皮捏捏' } });
  game.start();
  // Node 里没有 requestAnimationFrame，适配层会退回 setTimeout 循环；测完必须停掉，否则进程不退出。
  if (t) t.after(() => game.stop());
  return { platform, game };
}

function tap(fake, x, y, id = 1) {
  fake.handlers.touchStart(touchEvent(x, y, id));
  fake.handlers.touchEnd(touchEvent(x, y, id));
}

test('上屏画布按 pixelRatio 放大；安全区 / 胶囊 / 低端机标记读取正确', (t) => {
  const fake = createFakeTt();
  const p = createDouyinPlatform(fake.tt, {});
  assert.equal(fake.canvas.width, 390 * 3);
  assert.equal(fake.canvas.height, 844 * 3);
  assert.equal(p.width, 390);
  assert.equal(p.height, 844);
  assert.equal(p.dpr, 3);
  assert.equal(p.safeTop, 47);
  assert.equal(p.safeBottom, 34);
  assert.deepEqual(p.capsule, { left: 286, top: 51, width: 96, height: 32, right: 382, bottom: 83 });
  assert.equal(p.isLowEnd, false);
  assert.equal(p.name, 'douyin');
});

test('deviceScore 低的机器标为低端机；拿不到分数按中端', (t) => {
  const low = createFakeTt({ getSystemInfoSync: () => ({ windowWidth: 360, windowHeight: 640, pixelRatio: 2, platform: 'android', safeArea: { top: 24, bottom: 640 }, deviceScore: { overall: 6.1 } }) });
  assert.equal(createDouyinPlatform(low.tt, {}).isLowEnd, true);
  const unknown = createFakeTt({ getSystemInfoSync: () => ({ windowWidth: 360, windowHeight: 640, pixelRatio: 2, platform: 'android', deviceScore: { overall: -1 } }) });
  assert.equal(createDouyinPlatform(unknown.tt, {}).isLowEnd, false);
});

test('没有 getMenuButtonLayout（老基础库）也不崩：capsule 为 null', (t) => {
  const fake = createFakeTt({ getMenuButtonLayout: undefined });
  const p = createDouyinPlatform(fake.tt, {});
  assert.equal(p.capsule, null);
});

test('tt 触摸事件驱动：压 5 下 → 碎 → 今日 1，存档写进 setStorageSync', (t) => {
  const fake = createFakeTt();
  const { game } = boot(fake, t);
  game.beginForTest();
  const st = game.snapshot().layout.stage;
  for (let i = 0; i < 5; i++) tap(fake, st.cx, st.cy);
  const s = game.snapshot();
  assert.equal(s.broken, true);
  assert.equal(s.today, 1);
  assert.ok(fake.calls.vibrateShort >= 3, `震动应被调用多次，实际 ${fake.calls.vibrateShort}`);
  const saved = JSON.parse(fake.store.get('cuipininie.profile.v1'));
  assert.equal(saved.daily.count, 1);
  assert.equal(saved.total, 1);
  assert.ok(s.audioNodes > 0, 'tt.getAudioContext 可用时应合成声音');
  assert.equal(fake.audioStats.biquad, 0, '不应依赖 createBiquadFilter（抖音 AudioContext 没有）');
});

test('重新进入（重建平台与游戏）能从 tt 存储读回进度', (t) => {
  const fake = createFakeTt();
  let booted = boot(fake, t);
  booted.game.beginForTest();
  const st = booted.game.snapshot().layout.stage;
  for (let i = 0; i < 5; i++) tap(fake, st.cx, st.cy);

  const again = createFakeTt({ getStorageSync: fake.tt.getStorageSync, setStorageSync: fake.tt.setStorageSync });
  booted = boot(again, t);
  assert.equal(booted.game.snapshot().today, 1);
  assert.equal(booted.game.snapshot().total, 1);
});

test('分享：右上角回调返回 title/desc/query，且不含外链', (t) => {
  const fake = createFakeTt();
  const { game } = boot(fake, t);
  game.beginForTest();
  assert.equal(typeof fake.handlers.shareRequest, 'function', '应注册 tt.onShareAppMessage');
  const payload = fake.handlers.shareRequest({ channel: 'video', extra: { position: 'top' } });
  assert.equal(payload.title, '脆皮捏捏 · 咔嚓一下，烦恼碎掉');
  assert.match(payload.desc, /脆皮捏捏/);
  assert.ok(!/https?:\/\//.test(payload.desc));
  assert.equal(payload.query, 'from=share');
});

test('分享卡：toTempFilePath → saveImageToPhotosAlbum，提示保存成功', (t) => {
  const fake = createFakeTt();
  const { game } = boot(fake, t);
  game.beginForTest();
  const st = game.snapshot().layout.stage;
  for (let i = 0; i < 5; i++) tap(fake, st.cx, st.cy);
  const shareBtn = game.snapshot().layout.actions.find((a) => a.id === 'share');
  tap(fake, shareBtn.x + 10, shareBtn.y + 10);
  assert.equal(game.snapshot().panel, 'share');
  const rects = game.panelRects();
  tap(fake, rects.save.x + rects.save.w / 2, rects.save.y + rects.save.h / 2);
  assert.equal(fake.calls.tempFile.length, 1);
  assert.equal(fake.calls.tempFile[0].width, 1080);
  assert.equal(fake.calls.tempFile[0].height, 1350);
  assert.equal(fake.calls.album[0], 'ttfile://tmp/card-1.png');
  assert.match(game.snapshot().saveNote, /已保存到相册/);
});

test('相册授权被拒：给出可读提示，不崩', (t) => {
  const fake = createFakeTt({
    saveImageToPhotosAlbum: (o) => { o.fail && o.fail({ errMsg: 'saveImageToPhotosAlbum:fail auth deny' }); },
  });
  const { game } = boot(fake, t);
  game.beginForTest();
  const shareBtn = game.snapshot().layout.actions.find((a) => a.id === 'share');
  tap(fake, shareBtn.x + 10, shareBtn.y + 10);
  const rects = game.panelRects();
  tap(fake, rects.save.x + rects.save.w / 2, rects.save.y + rects.save.h / 2);
  assert.match(game.snapshot().saveNote, /相册权限/);
});

test('没有音频能力（老基础库）：静默无声，玩法照常', (t) => {
  const fake = createFakeTt({ getAudioContext: undefined });
  const { game } = boot(fake, t);
  game.beginForTest();
  const st = game.snapshot().layout.stage;
  for (let i = 0; i < 5; i++) tap(fake, st.cx, st.cy);
  assert.equal(game.snapshot().broken, true);
  assert.equal(game.snapshot().audioNodes, 0);
});

test('切后台/回前台：tt 的 onHide/onShow 回调被接住', (t) => {
  const fake = createFakeTt();
  const { game } = boot(fake, t);
  game.beginForTest();
  fake.handlers.hide();
  assert.equal(game.snapshot().paused, true);
  fake.handlers.show({ query: {} });
  assert.equal(game.snapshot().paused, false);
});

test('event 缺 changedTouches 时退回 touches，不崩', (t) => {
  const fake = createFakeTt();
  const { game } = boot(fake, t);
  game.beginForTest();
  const st = game.snapshot().layout.stage;
  fake.handlers.touchStart({ touches: [{ identifier: 1, clientX: st.cx, clientY: st.cy }] });
  fake.handlers.touchEnd({ touches: [{ identifier: 1, clientX: st.cx, clientY: st.cy }] });
  assert.equal(game.snapshot().pressure, 20);
});
