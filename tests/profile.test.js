const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../src/core/profile.js');

test('默认档案：今日 0、累计 0、音效开、震动开', () => {
  const p = P.defaultProfile('2026-12-26');
  assert.deepEqual(p.daily, { date: '2026-12-26', count: 0 });
  assert.equal(p.total, 0);
  assert.equal(p.sound, true);
  assert.equal(p.haptic, true);
});

test('损坏/异形数据一律回落，不抛错', () => {
  for (const raw of [null, undefined, 0, 'x', [], { daily: 'x' }, { total: -5, daily: { date: 'x', count: 'y' } }]) {
    const p = P.normalizeProfile(raw, '2026-12-26');
    assert.equal(p.total >= 0, true);
    assert.equal(Number.isInteger(p.daily.count), true);
    assert.equal(p.daily.count >= 0, true);
  }
});

test('跨日：今日清零，累计与偏好留下', () => {
  const p = P.normalizeProfile({ daily: { date: '2026-12-25', count: 7 }, total: 20, sound: false, haptic: false }, '2026-12-26');
  assert.equal(p.daily.count, 0);
  assert.equal(p.daily.date, '2026-12-26');
  assert.equal(p.total, 20);
  assert.equal(p.sound, false);
  assert.equal(p.haptic, false);
});

test('今日不可能多于累计（自洽修复）', () => {
  const p = P.normalizeProfile({ daily: { date: '2026-12-26', count: 9 }, total: 3 }, '2026-12-26');
  assert.ok(p.daily.count <= p.total);
});

test('捏碎 +1，满 10 只只触发一次 justFilled', () => {
  const p = P.defaultProfile('2026-12-26');
  let filled = 0;
  for (let i = 0; i < 12; i++) {
    const r = P.addBreak(p, { today: '2026-12-26' });
    if (r.justFilled) filled += 1;
  }
  assert.equal(filled, 1);
  assert.equal(p.daily.count, 12);
  assert.equal(p.total, 12);
  assert.equal(P.goalState(p.daily.count).full, true);
  assert.equal(P.goalState(3).percent, 30);
  assert.equal(P.goalState(3).remaining, 7);
});

test('跨日后的第一次捏碎：今日从 1 开始', () => {
  const p = P.defaultProfile('2026-12-25');
  P.addBreak(p, { today: '2026-12-25' });
  P.addBreak(p, { today: '2026-12-25' });
  const r = P.addBreak(p, { today: '2026-12-26' });
  assert.equal(p.daily.count, 1);
  assert.equal(r.count, 1);
  assert.equal(p.total, 3);
});

test('日期角标与分享文案', () => {
  assert.equal(P.formatDateChip('2026-12-26'), '12.26');
  assert.equal(P.formatDateChip('2026-01-05'), '1.05');
  const p = P.defaultProfile('2026-12-26');
  assert.match(P.buildShareText(p), /第一声咔嚓等你来|敲糖壳/);
  P.addBreak(p, { today: '2026-12-26' });
  const text = P.buildShareText(p, { gameName: '脆皮捏捏' });
  assert.match(text, /捏碎了 1 只糖壳桃桃/);
  assert.match(text, /脆皮捏捏/);
  assert.ok(!/https?:\/\//.test(text), '小游戏内分享文案不带外链');
});
