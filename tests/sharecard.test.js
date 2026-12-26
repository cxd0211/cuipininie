const test = require('node:test');
const assert = require('node:assert/strict');
const { buildShareCardModel, CARD_W, CARD_H } = require('../src/render/sharecard.js');
const { HEALTH_TEXT, HELP_STEPS, startButton, drawStart, drawHelp, drawShare, startButton: sb } = require('../src/render/panels.js');
const { computeLayout } = require('../src/render/layout.js');

test('分享卡尺寸 4:5 = 1080×1350', () => {
  assert.equal(CARD_W, 1080);
  assert.equal(CARD_H, 1350);
  assert.equal(CARD_W / CARD_H, 0.8);
});

test('分享卡文案：0 只如实说，不编成绩、不带链接', () => {
  const zero = buildShareCardModel({ count: 0, date: '2026-12-26' });
  assert.equal(zero.countText, '0');
  assert.match(zero.headline, /把烦恼捏碎/);
  assert.match(zero.note, /还没开敲/);
  assert.equal(zero.dateChip, '12.26');
  assert.equal(zero.footer, '脆皮捏捏 · 抖音小游戏');

  const three = buildShareCardModel({ count: 3, date: '2026-12-26' });
  assert.match(three.note, /今天已经捏碎了 3 只糖壳桃桃/);
  assert.match(three.headline, /咔嚓一下/);
  assert.ok(!JSON.stringify(three).includes('http'), '卡片不印外链');
});

test('分享卡文案：异常输入回落为 0', () => {
  const m = buildShareCardModel({ count: 'abc', date: 'x' });
  assert.equal(m.count, 0);
  assert.equal(m.dateChip, '');
});

test('健康游戏忠告：全文与规范一致', () => {
  assert.equal(HEALTH_TEXT, '抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。');
  assert.ok(HELP_STEPS.length === 4);
});

test('启动页按钮在屏内且够大（各机型）', () => {
  for (const [w, h] of [[320, 568], [390, 844], [430, 932], [360, 640]]) {
    const L = computeLayout({ width: w, height: h, safeTop: 24, safeBottom: 0, capsule: null });
    const b = startButton(L);
    assert.ok(b.h >= 44 && b.x >= 0 && b.x + b.w <= w && b.y + b.h <= h);
  }
});
