/**
 * 脆皮捏捏 · 现场合成音效（零音频文件）。
 * 只用 Web Audio 的最小交集：createOscillator / createGain / createBuffer / createBufferSource。
 * 抖音的 tt.getAudioContext() 没有 createBiquadFilter，所以「噪声」在生成缓冲区时就按颜色做好
 * （亮噪 = 相邻样本差分；闷噪 = 一阶低通），播放时不依赖滤波器节点。
 * 音色与 H5 原型一致：按下小「咔」、三级裂纹越来越亮、碎裂多层咔嚓 + 低频闷响、裹壳沙沙。
 */

const TAU = Math.PI * 2;

function createSynth(platform, options = {}) {
  let ctx = null;
  let master = null;
  let noiseBuffers = null;
  let unavailable = false;
  let created = 0; // 生成过多少声音（验收时用来断言“静音不再创建节点”）

  function ensureContext() {
    if (unavailable) return null;
    if (ctx) return ctx;
    try {
      const c = platform.createAudioContext();
      if (!c) { unavailable = true; return null; }
      ctx = c;
      master = c.createGain();
      master.gain.value = 0.8;
      master.connect(c.destination);
      return ctx;
    } catch {
      unavailable = true;
      return null;
    }
  }

  function ready() {
    const c = ensureContext();
    if (!c) return null;
    try { if (c.state === 'suspended' && typeof c.resume === 'function') c.resume(); } catch { /* noop */ }
    return c;
  }

  /** 生成 0.4 秒的噪声缓冲：bright=true 为亮噪（差分），false 为闷噪（一阶低通）。 */
  function makeNoise(c, bright) {
    const length = Math.max(64, Math.floor(c.sampleRate * 0.4));
    let buffer;
    try { buffer = c.createBuffer(1, length, c.sampleRate); } catch { return null; }
    let data;
    try { data = buffer.getChannelData(0); } catch { return null; }
    let seed = 918273;
    let lp = 0;
    let prev = 0;
    for (let i = 0; i < length; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const white = (seed / 0xffffffff) * 2 - 1;
      if (bright) {
        data[i] = (white - prev) * 0.5;
        prev = white;
      } else {
        lp += (white - lp) * 0.18;
        data[i] = lp * 2.2;
      }
    }
    return buffer;
  }

  function noises() {
    if (noiseBuffers) return noiseBuffers;
    const c = ensureContext();
    if (!c) return null;
    noiseBuffers = { bright: makeNoise(c, true), dark: makeNoise(c, false) };
    return noiseBuffers;
  }

  /** 一个振荡器音：频率从 freq 滑到 endFreq，音量包络先起后落。 */
  function tone({ freq, endFreq, time = 0.16, gain = 0.08, type = 'sine', delay = 0 }) {
    const c = ready();
    if (!c) return;
    try {
      const t0 = c.currentTime + delay;
      const osc = c.createOscillator();
      const amp = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freq), t0);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + time);
      amp.gain.setValueAtTime(0.0001, t0);
      amp.gain.exponentialRampToValueAtTime(Math.max(0.0001, gain), t0 + 0.014);
      amp.gain.exponentialRampToValueAtTime(0.0001, t0 + time);
      osc.connect(amp);
      amp.connect(master);
      osc.start(t0);
      osc.stop(t0 + time + 0.03);
      created += 1;
      setTimeout(() => {
        try { amp.disconnect(); osc.disconnect(); } catch { /* noop */ }
      }, Math.round((delay + time + 0.2) * 1000));
    } catch { /* 音效只做好事，失败不打断捏捏 */ }
  }

  /** 一段噪声：用缓冲区颜色 + 包络做出「脆」或「闷」的质感。 */
  function noise({ time = 0.12, gain = 0.025, bright = true, delay = 0 }) {
    const c = ready();
    if (!c) return;
    const buffers = noises();
    if (!buffers || typeof c.createBufferSource !== 'function') return;
    const buffer = bright ? buffers.bright : buffers.dark;
    if (!buffer) return;
    try {
      const t0 = c.currentTime + delay;
      const src = c.createBufferSource();
      src.buffer = buffer;
      const amp = c.createGain();
      amp.gain.setValueAtTime(0.0001, t0);
      amp.gain.exponentialRampToValueAtTime(Math.max(0.0001, gain), t0 + 0.012);
      amp.gain.exponentialRampToValueAtTime(0.0001, t0 + time);
      src.connect(amp);
      amp.connect(master);
      src.start(t0);
      src.stop(t0 + time + 0.03);
      created += 1;
      setTimeout(() => {
        try { amp.disconnect(); src.disconnect(); } catch { /* noop */ }
      }, Math.round((delay + time + 0.2) * 1000));
    } catch { /* noop */ }
  }

  return {
    /** 诊断用：已创建的声音节点数。 */
    get created() { return created; },
    get available() { return !unavailable && !!ctx; },
    /** 第一次用户手势时调用：创建并唤醒音频上下文（抖音不创建就不出声）。 */
    unlock() { ready(); },

    /** 按下糖壳：一小口清脆的「咔」，level 0 只是轻触。 */
    tick(level = 0) {
      const lift = Math.max(0, Math.min(3, Number(level) || 0));
      noise({ time: 0.03 + lift * 0.008, gain: 0.02 + lift * 0.01, bright: true });
      tone({ freq: 760 + lift * 240, endFreq: 520 + lift * 110, time: 0.024 + lift * 0.004, gain: 0.02 + lift * 0.006, type: 'triangle' });
    },

    /** 裂纹升一级：更亮更长的脆响。 */
    crack(level = 1) {
      const lift = Math.max(1, Math.min(3, Number(level) || 1));
      noise({ time: 0.045 + lift * 0.012, gain: 0.035 + lift * 0.012, bright: true });
      tone({ freq: 980 + lift * 300, endFreq: 640 + lift * 130, time: 0.03 + lift * 0.006, gain: 0.026 + lift * 0.006, type: 'triangle' });
    },

    /** 碎裂：几粒高低不一的脆裂 + 一下闷闷的「咔嚓」底响。 */
    shatter() {
      [0, 0.036, 0.078, 0.118, 0.16].forEach((delay, i) => {
        noise({ time: 0.055 + i * 0.012, gain: 0.07 - i * 0.006, bright: true, delay });
      });
      noise({ time: 0.24, gain: 0.045, bright: false, delay: 0.01 });
      tone({ freq: 185, endFreq: 62, time: 0.22, gain: 0.11, type: 'sine' });
      tone({ freq: 1280, endFreq: 560, time: 0.085, gain: 0.035, type: 'triangle', delay: 0.012 });
    },

    /** 重新裹壳：一层轻扫的沙沙声与柔和的两音。 */
    wrap() {
      noise({ time: 0.27, gain: 0.024, bright: true });
      tone({ freq: 392, endFreq: 523.25, time: 0.2, gain: 0.052, type: 'sine' });
      tone({ freq: 523.25, endFreq: 659.25, time: 0.25, gain: 0.04, type: 'sine', delay: 0.095 });
    },

    /** 碎后揉软芯：软软的下行「啾」。 */
    softPress(deep = false) {
      if (deep) {
        tone({ freq: 490, endFreq: 165, time: 0.34, gain: 0.085, type: 'sine' });
        tone({ freq: 247, endFreq: 118, time: 0.38, gain: 0.045, type: 'sine', delay: 0.02 });
      } else {
        tone({ freq: 529, endFreq: 243, time: 0.18, gain: 0.1, type: 'sine' });
        noise({ time: 0.12, gain: 0.02, bright: false });
      }
    },

    /** 揉软芯松手：往上弹的小「啵」。 */
    softRelease() {
      tone({ freq: 320, endFreq: 620, time: 0.14, gain: 0.06, type: 'sine' });
    },

    /** 今日 10 只满格：轻柔的四音小和弦。 */
    celebrate() {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        tone({ freq, endFreq: freq * 1.002, time: 0.42, gain: 0.06, type: 'sine', delay: i * 0.085 });
        tone({ freq: freq * 2, endFreq: freq * 2, time: 0.3, gain: 0.016, type: 'sine', delay: i * 0.085 });
      });
      noise({ time: 0.3, gain: 0.015, bright: true, delay: 0.05 });
    },

    /** 按钮轻点。 */
    blip() {
      tone({ freq: 660, endFreq: 880, time: 0.07, gain: 0.04, type: 'sine' });
    },
  };
}

module.exports = { createSynth, TAU };
