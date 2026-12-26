/**
 * 脆皮捏捏 · 抖音小游戏入口。
 * 三个必要文件：game.js（本文件）、game.json（配置）、project.config.json（工程）。
 * 运行环境没有 DOM / window，只有 tt API 与 Canvas 2D；平台差异全部收在 src/platform/。
 */

try {
  require('./src/main.js').boot();
} catch (err) {
  // 启动失败不能白屏：尽量在画布上写一行可读的提示，同时把错误抛给控制台。
  console.error('[脆皮捏捏] 启动失败', err);
  try {
    const tt = globalThis.tt;
    if (tt && typeof tt.createCanvas === 'function') {
      const canvas = tt.createCanvas();
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#FFF7EC';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#4A342E';
      ctx.font = '20px sans-serif';
      ctx.fillText('加载出了点小问题，请重新打开试试', 24, canvas.height / 2);
    }
  } catch (_) { /* 连提示都画不出来时，至少控制台里有错误 */ }
}
