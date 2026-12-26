/**
 * 震动反馈（抖音 tt.vibrateShort / tt.vibrateLong 适配）。
 * 浏览器里是 navigator.vibrate(12) 的三拍；抖音的 vibrateShort 时长由系统定
 * （安卓 30ms、iOS 15ms），不能指定毫秒，所以改成「节拍」表达：
 *  - crack（裂纹升一级）：一下短震；
 *  - break（咔嚓碎开）：短-短-短 三拍，间隔 70ms，呼应原型的 26/28/46ms 三连。
 * 只在音效开启时震（与原型一致：静音就不震），失败静默跳过。
 */

const PATTERNS = {
  crack: [0],
  break: [0, 70, 140],
};

function createHaptics(platform) {
  let timers = [];

  function clear() {
    for (const t of timers) clearTimeout(t);
    timers = [];
  }

  return {
    /** 平台是否声明支持（浏览器没有 navigator.vibrate 时为 false）。 */
    get supported() {
      return !!(platform && typeof platform.vibrate === 'function');
    },
    pulse(kind, enabled = true) {
      if (!enabled || !this.supported) return false;
      const beats = PATTERNS[kind];
      if (!beats) return false;
      clear();
      for (const delay of beats) {
        const fire = () => { try { platform.vibrate('short'); } catch { /* noop */ } };
        if (delay === 0) fire();
        else timers.push(setTimeout(fire, delay));
      }
      return true;
    },
    /** 离开前台时把没震完的节拍取消。 */
    cancel() { clear(); },
  };
}

module.exports = { createHaptics, PATTERNS };
