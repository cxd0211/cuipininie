const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../src/core/rules.js');

test('阈值：25 / 50 / 75 依次三级裂纹', () => {
  assert.equal(R.crispLevelFor(0), 0);
  assert.equal(R.crispLevelFor(24.9), 0);
  assert.equal(R.crispLevelFor(25), 1);
  assert.equal(R.crispLevelFor(50), 2);
  assert.equal(R.crispLevelFor(75), 3);
  assert.equal(R.crispLevelFor(100), 3);
  assert.equal(R.crispLevelFor(-5), 0);
  assert.equal(R.crispLevelFor('abc'), 0);
});

test('连点 5 下正好碎，第 4 下之前不碎', () => {
  const s = R.createCrispState();
  for (let i = 1; i <= 4; i++) {
    const r = R.addCrispPressure(s, R.crispTap());
    assert.equal(r.justBroke, false);
    assert.equal(s.broken, false);
    assert.equal(s.pressure, i * 20);
  }
  const r5 = R.addCrispPressure(s, R.crispTap());
  assert.equal(r5.justBroke, true);
  assert.equal(s.broken, true);
  assert.equal(s.pressure, 100);
  // 已碎后再加压力不再触发 justBroke
  const r6 = R.addCrispPressure(s, 50);
  assert.equal(r6.justBroke, false);
  assert.equal(s.pressure, 100);
});

test('新跨过的等级一次性列出（跨级也给全部）', () => {
  const s = R.createCrispState();
  const r = R.addCrispPressure(s, 80);
  assert.deepEqual(r.newLevels, [1, 2, 3]);
  assert.equal(r.justBroke, false);
  assert.equal(s.level, 3);
});

test('按住加压：62/秒，双指 ×1.8，dt 上限 0.25 秒', () => {
  assert.ok(Math.abs(R.crispFramePressure(0.25) - 15.5) < 1e-9);
  assert.ok(Math.abs(R.crispFramePressure(0.25, 2) - 15.5 * 1.8) < 1e-9);
  assert.ok(Math.abs(R.crispFramePressure(10) - 62 * 0.25) < 1e-9, '切后台回来的大 dt 只按 0.25s 计');
  assert.equal(R.crispFramePressure(-1), 0);
  assert.ok(Math.abs(R.crispFramePressure(0.25, 0) - 15.5) < 1e-9);
});

test('按住约 1.29 秒碎：按下先 +20，再按 62/秒累计（逐帧 60fps 积分）', () => {
  const s = R.createCrispState();
  R.addCrispPressure(s, R.crispTap());
  let t = 0;
  let broke = false;
  for (let i = 0; i < 400 && !broke; i++) {
    const r = R.addCrispPressure(s, R.crispFramePressure(1 / 60, 1));
    t += 1 / 60;
    broke = r.justBroke;
  }
  assert.ok(broke, '应该会碎');
  assert.ok(t > 1.2 && t < 1.4, `按住碎裂时间 ${t.toFixed(2)}s 应在 1.2–1.4s（80 / 62 ≈ 1.29s）`);
});

test('reset 回到完整糖壳', () => {
  const s = R.createCrispState();
  R.addCrispPressure(s, 100);
  assert.equal(s.broken, true);
  R.resetCrispState(s);
  assert.deepEqual(s, { pressure: 0, level: 0, broken: false });
});
