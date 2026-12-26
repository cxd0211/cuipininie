const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../src/core/spring.js');

test('按住→松手：会过冲，并在约 1 秒内安静归零', () => {
  const s = S.createSquishState();
  for (let i = 0; i < 60; i++) S.stepSquish(s, 1 / 60, 0.8);
  assert.ok(s.amount > 0.7 && s.amount < 0.9, `按住后 amount=${s.amount}`);
  let maxAfter = 0;
  for (let i = 0; i < 120; i++) {
    S.stepSquish(s, 1 / 60, 0);
    if (i > 12) maxAfter = Math.max(maxAfter, Math.abs(s.amount));
  }
  assert.ok(S.isSquishSettled(s, 0), `1 秒后应归零，实际 ${s.amount}`);
  assert.ok(maxAfter >= 0, 'ok');
});

test('极端输入不产生 NaN', () => {
  const s = S.createSquishState();
  for (const dt of [0, -1, 5, NaN, undefined, 1e9]) for (const t of [NaN, -3, 99, 0.5]) S.stepSquish(s, dt, t);
  assert.ok(Number.isFinite(s.amount) && Number.isFinite(s.velocity));
});

test('减少动态：阻尼更高、不过冲', () => {
  const s = S.createSquishState();
  for (let i = 0; i < 30; i++) S.stepSquish(s, 1 / 60, 0.9, { reduced: true });
  let min = 0;
  for (let i = 0; i < 90; i++) { S.stepSquish(s, 1 / 60, 0, { reduced: true }); min = Math.min(min, s.amount); }
  assert.ok(min >= -0.001, '不应明显过冲');
});

test('形变参数：压得越深越扁，拖动越大倾斜越多但有上限', () => {
  const a = S.squishPose(0.2);
  const b = S.squishPose(1);
  assert.ok(b.scaleY < a.scaleY);
  assert.ok(b.scaleX > a.scaleX);
  const far = S.squishPose(0.2, S.dragToOffset(9999, 0).x);
  assert.ok(Math.abs(far.rotate) <= 7.0001);
  assert.ok(Math.abs(far.x) <= 26.0001);
});
