const test = require('node:test');
const assert = require('node:assert/strict');
const { createSynth } = require('../src/audio/synth.js');
const { createHaptics } = require('../src/haptics.js');

function mockAudio() {
  const stats = { osc: 0, buf: 0 };
  const node = () => ({ connect() {}, disconnect() {}, start() {}, stop() {}, frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} } });
  const ctx = {
    currentTime: 0, sampleRate: 44100, state: 'running', destination: {},
    createGain: () => node(),
    createOscillator: () => { stats.osc += 1; return { ...node(), type: '' }; },
    createBuffer: () => ({ getChannelData: () => new Float32Array(2048) }),
    createBufferSource: () => { stats.buf += 1; return { ...node(), buffer: null }; },
  };
  return { ctx, stats };
}

test('没有音频上下文：所有音效静默跳过、不抛错', () => {
  const s = createSynth({ createAudioContext: () => null });
  for (const fn of ['tick', 'crack', 'shatter', 'wrap', 'softPress', 'softRelease', 'celebrate', 'blip']) {
    assert.doesNotThrow(() => s[fn]());
  }
  assert.equal(s.created, 0);
});

test('碎裂音：多层噪声 + 低频闷响；裂纹升级比按下更响', () => {
  const { ctx, stats } = mockAudio();
  const s = createSynth({ createAudioContext: () => ctx });
  s.tick(0);
  const afterTick = s.created;
  assert.ok(afterTick >= 1);
  s.shatter();
  assert.ok(s.created - afterTick >= 6, `碎裂应创建多层声音，实际新增 ${s.created - afterTick}`);
  assert.ok(stats.osc >= 3, '应有振荡器（低音 + 高频颗粒）');
  assert.equal(s.available, true);
});

test('音频上下文被挂起时会尝试 resume', () => {
  let resumed = 0;
  const { ctx } = mockAudio();
  ctx.state = 'suspended';
  ctx.resume = () => { resumed += 1; };
  const s = createSynth({ createAudioContext: () => ctx });
  s.blip();
  assert.ok(resumed >= 1);
});

test('震动：关掉就不震；裂纹一下，碎裂三拍', async () => {
  let count = 0;
  const h = createHaptics({ vibrate: () => { count += 1; return true; } });
  assert.equal(h.supported, true);
  assert.equal(h.pulse('crack', false), false);
  assert.equal(count, 0);
  h.pulse('crack', true);
  assert.equal(count, 1);
  h.pulse('break', true);
  assert.equal(count, 2, '第一拍立即');
  await new Promise((r) => setTimeout(r, 260));
  assert.equal(count, 4, '共三拍');
  assert.equal(h.pulse('unknown', true), false);
});

test('平台没有震动能力：静默返回 false', () => {
  const h = createHaptics({});
  assert.equal(h.supported, false);
  assert.equal(h.pulse('break', true), false);
});
