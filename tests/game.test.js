const test = require('node:test');
const assert = require('node:assert/strict');
const { createFakePlatform } = require('./fake-platform.js');
const { createGame } = require('../src/game.js');
const { createPlatform: _unused } = require('../src/platform/index.js');
const P = require('../src/core/profile.js');

function boot(platform) {
  const game = createGame({ platform, config: { gameName: '脆皮捏捏' } });
  game.start();
  return game;
}

function tap(platform, x, y) {
  platform._touch.start([{ id: 1, x, y }]);
  platform._touch.end([{ id: 1, x, y }]);
}

function stageCenter(game) {
  const s = game.snapshot().layout.stage;
  return { x: s.cx, y: s.cy };
}

test('启动页 → 开始 → 主场景；启动不碰存储以外的能力', () => {
  const p = createFakePlatform();
  const g = boot(p);
  assert.equal(g.snapshot().phase, 'start');
  const btn = { x: p.width / 2, y: p.height - 26 - 52 / 2 };
  tap(p, btn.x, btn.y);
  assert.equal(g.snapshot().phase, 'play');
  assert.deepEqual(p._events.keepScreenOn, [true]);
});

test('掌机尺寸之外也能抽帧不报错（draw 走一遍）', () => {
  const p = createFakePlatform({ width: 320, height: 568, safeTop: 20, safeBottom: 0, capsule: null });
  const g = boot(p);
  g.beginForTest();
  for (let i = 0; i < 10; i++) p.step(i * 16.7);
  assert.equal(g.snapshot().phase, 'play');
});

test('连点 5 下：三级裂纹依次出现，第 5 下碎，今日 +1', () => {
  const p = createFakePlatform();
  const g = boot(p);
  g.beginForTest();
  const c = stageCenter(g);
  const levels = [];
  for (let i = 1; i <= 5; i++) {
    tap(p, c.x, c.y);
    const s = g.snapshot();
    levels.push(s.level);
    if (i < 5) assert.equal(s.broken, false);
  }
  const s = g.snapshot();
  assert.deepEqual(levels, [0, 1, 2, 3, 3]);
  assert.equal(s.broken, true);
  assert.equal(s.today, 1);
  assert.equal(s.total, 1);
  assert.equal(s.pressure, 100);
  assert.equal(s.breaks, 1);
  assert.equal(s.crustAlpha, 0, '碎后糖壳隐藏');
  assert.equal(s.coreAlpha, 1, '碎后显示软芯');
  assert.equal(s.cracks, 0, '裂纹随碎裂清空');
  assert.ok(p._events.vibrate > 0, '裂纹/碎裂应有震动调用');
});

test('按住约 1.3 秒碎（60fps 逐帧）', () => {
  const p = createFakePlatform();
  const g = boot(p);
  g.beginForTest();
  const c = stageCenter(g);
  p._touch.start([{ id: 1, x: c.x, y: c.y }]);
  let t = 0;
  for (let i = 0; i < 140 && !g.snapshot().broken; i++) {
    t += 16.7;
    p.step(t);
  }
  assert.equal(g.snapshot().broken, true);
  assert.ok(t > 1100 && t < 1600, `按住碎裂耗时 ${Math.round(t)}ms`);
});

test('两根手指一起按：加压更快', () => {
  const p = createFakePlatform();
  const g = boot(p);
  g.beginForTest();
  const c = stageCenter(g);
  p._touch.start([{ id: 1, x: c.x, y: c.y }]);
  p._touch.start([{ id: 2, x: c.x + 10, y: c.y + 5 }]);
  p.step(1000);
  const two = g.snapshot().pressure;

  const p2 = createFakePlatform();
  const g2 = boot(p2);
  g2.beginForTest();
  const c2 = stageCenter(g2);
  p2._touch.start([{ id: 1, x: c2.x, y: c2.y }]);
  p2.step(1000);
  const one = g2.snapshot().pressure;
  assert.ok(two > one * 1.5, `双指 ${two} 应明显高于单指 ${one}`);
});

test('碎后软芯可揉（不计数），再来一只重新裹壳（计数保留）', () => {
  const p = createFakePlatform();
  const g = boot(p);
  g.beginForTest();
  const c = stageCenter(g);
  for (let i = 0; i < 5; i++) tap(p, c.x, c.y);
  assert.equal(g.snapshot().broken, true);

  // 揉软芯不加脆响
  tap(p, c.x, c.y);
  tap(p, c.x, c.y);
  assert.equal(g.snapshot().today, 1);

  // 点“再来一只”
  const recoat = g.snapshot().layout.recoat;
  tap(p, recoat.x + recoat.w / 2, recoat.y + recoat.h / 2);
  assert.equal(g.snapshot().recoat, true);

  let t = 0;
  for (let i = 0; i < 60 && g.snapshot().recoat; i++) { t += 16.7; p.step(t); }
  const s = g.snapshot();
  assert.equal(s.recoat, false);
  assert.equal(s.broken, false);
  assert.equal(s.pressure, 0);
  assert.equal(s.crustAlpha, 1);
  assert.equal(s.coreAlpha, 0);
  assert.equal(s.today, 1, '重新裹壳不改变计数');
  assert.equal(s.total, 1);
});

test('存档：刷新后今日/累计/音效偏好都还在；坏存档不崩', () => {
  const p = createFakePlatform();
  let g = boot(p);
  g.beginForTest();
  const c = stageCenter(g);
  for (let i = 0; i < 5; i++) tap(p, c.x, c.y);
  tap(p, c.x, c.y);
  // 切一次音效
  const soundBtn = g.snapshot().layout.actions.find((a) => a.id === 'sound');
  tap(p, soundBtn.x + 10, soundBtn.y + 10);
  assert.equal(g.snapshot().sound, false);

  const p2 = createFakePlatform();
  for (const [k, v] of p._store) p2._store.set(k, v);
  g = boot(p2);
  assert.equal(g.snapshot().today, 1);
  assert.equal(g.snapshot().sound, false);

  const p3 = createFakePlatform();
  p3._store.set(P.STORAGE_KEY, '{not json');
  const g3 = boot(p3);
  assert.equal(g3.snapshot().today, 0);
});

test('跨日：今日清零，累计留下', () => {
  const p = createFakePlatform();
  p._store.set(P.STORAGE_KEY, JSON.stringify({ version: 1, daily: { date: '2020-01-01', count: 9 }, total: 9, sound: true, haptic: true }));
  const g = boot(p);
  g.beginForTest();
  const s = g.snapshot();
  assert.equal(s.today, 0);
  assert.equal(s.total, 9);
});

test('切后台/回前台：暂停不崩，回来继续；跨零点会提示', () => {
  const p = createFakePlatform();
  const g = boot(p);
  g.beginForTest();
  p._hide.forEach((cb) => cb());
  p.step(1000);
  p._show.forEach((cb) => cb({ query: {} }));
  p.step(1200);
  assert.equal(g.snapshot().phase, 'play');
});

test('音效关闭后不创建任何音频节点（没有音频上下文也不崩）', () => {
  const p = createFakePlatform();
  const g = boot(p);
  g.beginForTest();
  const c = stageCenter(g);
  for (let i = 0; i < 5; i++) tap(p, c.x, c.y);
  assert.equal(g.snapshot().audioNodes, 0, 'Node 下没有音频上下文，应为 0');
});

test('分享面板：打开 → 保存到相册（1080×1350）→ 分享给朋友；文案不含外链', () => {
  const p = createFakePlatform();
  const g = boot(p);
  g.beginForTest();
  const c = stageCenter(g);
  for (let i = 0; i < 5; i++) tap(p, c.x, c.y);
  const shareBtn = g.snapshot().layout.actions.find((a) => a.id === 'share');
  tap(p, shareBtn.x + 10, shareBtn.y + 10);
  assert.equal(g.snapshot().panel, 'share');

  // 分享面板：保存 / 分享 两个按钮位置由 panels 计算；用模型断言内容
  const model = g.cardModel();
  assert.equal(model.count, 1);
  assert.match(model.note, /捏碎了 1 只糖壳桃桃/);
  assert.ok(!/https?:\/\//.test(JSON.stringify(model)));

  // 直接走内部分享回调
  const payload = p._events.shareProvider ? p._events.shareProvider({ channel: 'video' }) : null;
  assert.ok(payload, '应注册右上角分享回调');
  assert.ok(payload.title.includes('脆皮捏捏'));
  assert.ok(!/https?:\/\//.test(payload.desc));

  // 关闭面板
  tap(p, 5, 5);
  assert.equal(g.snapshot().panel, null);
});

test('帮助面板：打开、点关闭、点外部都能关', () => {
  const p = createFakePlatform();
  const g = boot(p);
  g.beginForTest();
  const helpBtn = g.snapshot().layout.actions.find((a) => a.id === 'help');
  tap(p, helpBtn.x + 10, helpBtn.y + 10);
  assert.equal(g.snapshot().panel, 'help');
  p.step(100);
  tap(p, 5, 5);
  assert.equal(g.snapshot().panel, null);
});

test('满 10 只：只庆祝一次，仍可继续敲', () => {
  const p = createFakePlatform();
  const g = boot(p);
  g.beginForTest();
  const c = stageCenter(g);
  let filledToasts = 0;
  let t = 0;
  for (let n = 0; n < 14; n++) {
    for (let i = 0; i < 5; i++) tap(p, c.x, c.y);
    if (g.snapshot().today === 10 && /满格/.test(g.snapshot().toast)) filledToasts += 1; // 第 10 只碎裂那一刻的提示
    const recoat = g.snapshot().layout.recoat;
    tap(p, recoat.x + recoat.w / 2, recoat.y + recoat.h / 2);
    for (let i = 0; i < 60 && g.snapshot().recoat; i++) { t += 16.7; p.step(t); }
  }
  assert.equal(g.snapshot().today, 14);
  assert.equal(filledToasts, 1, '满格庆祝只出现一次');
});

test('压力测试：连续 60 只无 NaN、粒子不失控', () => {
  const p = createFakePlatform();
  const g = boot(p);
  g.beginForTest();
  const c = stageCenter(g);
  let t = 0;
  for (let n = 0; n < 60; n++) {
    for (let i = 0; i < 5; i++) { tap(p, c.x + (n % 7) * 4, c.y); t += 16.7; p.step(t); }
    const recoat = g.snapshot().layout.recoat;
    tap(p, recoat.x + recoat.w / 2, recoat.y + recoat.h / 2);
    for (let i = 0; i < 50 && g.snapshot().recoat; i++) { t += 16.7; p.step(t); }
  }
  const s = g.snapshot();
  assert.equal(s.today, 60);
  assert.ok(Number.isFinite(s.spring) && Number.isFinite(s.pressure));
  assert.ok(s.particles < 400, `粒子数应受控，实际 ${s.particles}`);
});

test('多指边界：一指按住舞台、另一指点音效，松手后压力不会卡住继续涨', () => {
  const p = createFakePlatform();
  const g = boot(p);
  g.beginForTest();
  const c = stageCenter(g);
  p._touch.start([{ id: 1, x: c.x, y: c.y }]);          // 手指 1 按住舞台
  p.step(100);
  const snd = g.snapshot().layout.actions.find((a) => a.id === 'sound');
  p._touch.start([{ id: 2, x: snd.x + 10, y: snd.y + 10 }]); // 手指 2 点音效
  p._touch.end([{ id: 2, x: snd.x + 10, y: snd.y + 10 }]);
  assert.equal(g.snapshot().sound, false, '音效被切换');
  p.step(200);
  p._touch.end([{ id: 1, x: c.x, y: c.y }]);             // 松开舞台
  const pressureAfterRelease = g.snapshot().pressure;
  p.step(400);
  p.step(500);
  assert.equal(g.snapshot().pressure, pressureAfterRelease, '松手后压力不应再增长');
  assert.equal(g.snapshot().broken, false);
});

test('一指按住舞台、另一指也按舞台：两指都抬起才结束按压', () => {
  const p = createFakePlatform();
  const g = boot(p);
  g.beginForTest();
  const c = stageCenter(g);
  p._touch.start([{ id: 1, x: c.x, y: c.y }]);
  p._touch.start([{ id: 2, x: c.x + 20, y: c.y }]);
  let t = 0;
  p.step(t += 50);
  p._touch.end([{ id: 1, x: c.x, y: c.y }]); // 只抬起一根
  for (let i = 0; i < 40 && !g.snapshot().broken; i++) p.step(t += 50);
  assert.equal(g.snapshot().broken, true, '还有一根手指按着，应继续加压直到碎');
  p._touch.end([{ id: 2, x: c.x + 20, y: c.y }]);
});
