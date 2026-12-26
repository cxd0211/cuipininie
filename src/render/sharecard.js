/**
 * 「今日脆响」分享卡：1080×1350（4:5）纯 Canvas 2D 绘制。
 * 同一份绘制函数既能画进离屏画布（保存到相册），也能按比例缩进面板里预览，
 * 不依赖 DOM、不依赖网络、不引用外部图片。
 *
 * 抖音差异：tt.shareAppMessage 不能带图片（分享图由后台「分享配置」决定），
 * 所以卡片只走「保存到相册」，再由玩家自己发出去。文案里不出现任何外链。
 */

const { THEME: T, fontOf } = require('./theme.js');
const { drawPeach } = require('./peach.js');
const { rr, wrapText, measure } = require('./hud.js');

const CARD_W = 1080;
const CARD_H = 1350;

/** 卡片上的纯文案（可单测）。0 只也如实显示，不编成绩。 */
function buildShareCardModel({ count = 0, date = '', goal = 10, gameName = '脆皮捏捏' } = {}) {
  const n = Number(count);
  const safe = Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
  const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(String(date)) ? String(date) : '';
  const [, month = '', day = ''] = cleanDate.split('-');
  const dateChip = month && day ? `${Number(month)}.${Number(day)}` : '';
  return {
    count: safe,
    goal: Math.max(1, Math.floor(Number(goal) || 10)),
    countText: String(safe),
    date: cleanDate,
    dateChip,
    dateLong: cleanDate ? cleanDate.replace(/-/g, '.') : '',
    headline: safe > 0 ? '咔嚓一下，\n烦恼碎掉。' : '来听个响，\n把烦恼捏碎。',
    note: safe > 0 ? `今天已经捏碎了 ${safe} 只糖壳桃桃` : '今天还没开敲，第一声咔嚓等你来',
    footer: `${gameName} · 抖音小游戏`,
    tag: '今日脆响',
  };
}

function sparkle(ctx, x, y, r, color, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCard(ctx, model) {
  const W = CARD_W;
  const H = CARD_H;

  // 底
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#FFF9EB');
  bg.addColorStop(0.55, '#FFEBC2');
  bg.addColorStop(1, '#FFD995');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(930, 170, 310, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.32;
  ctx.fillStyle = T.glow;
  ctx.beginPath();
  ctx.arc(80, 1230, 260, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.fillStyle = 'rgba(138, 74, 18, 0.14)';
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 6; col++) {
      ctx.beginPath();
      ctx.arc(84 + col * 30, 92 + row * 30, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // 今日脆响标签
  ctx.save();
  rr(ctx, 78, 186, 232, 68, 34);
  ctx.fillStyle = T.butter;
  ctx.fill();
  ctx.restore();
  ctx.font = fontOf(34, 700, 'sans');
  ctx.fillStyle = T.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(model.tag, 110, 221);

  // 日期角标
  if (model.dateChip) {
    ctx.save();
    rr(ctx, W - 78 - 180, 190, 180, 60, 30);
    ctx.fillStyle = 'rgba(255,252,245,0.92)';
    ctx.fill();
    ctx.restore();
    ctx.font = fontOf(30, 600, 'sans');
    ctx.fillStyle = T.accentDeep;
    ctx.textAlign = 'center';
    ctx.fillText(model.dateChip, W - 78 - 90, 221);
    ctx.textAlign = 'left';
  }

  // 大标题（两行）
  ctx.font = fontOf(88, 700, 'display');
  ctx.fillStyle = T.ink;
  ctx.textBaseline = 'alphabetic';
  const lines = model.headline.split('\n');
  lines.forEach((line, i) => ctx.fillText(line, 76, 392 + i * 104));

  // 桃桃：软垫 + 主角（软垫从标题下方开始，不再压住第二行标题）
  const cx = W / 2;
  const cy = 812;
  const artR = 216;
  const padTop = 532;
  const padH = 556;
  ctx.save();
  const padG = ctx.createLinearGradient(cx - 380, padTop, cx + 380, padTop + padH);
  padG.addColorStop(0, '#FFF8E9');
  padG.addColorStop(1, '#FFDD9C');
  rr(ctx, cx - 396, padTop, 792, padH, 170);
  ctx.fillStyle = padG;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();

  // 影子
  ctx.save();
  const sh = ctx.createRadialGradient(cx, cy + artR * 0.9, 0, cx, cy + artR * 0.9, artR * 0.8);
  sh.addColorStop(0, 'rgba(140,88,30,0.26)');
  sh.addColorStop(1, 'rgba(140,88,30,0)');
  ctx.fillStyle = sh;
  ctx.beginPath();
  ctx.ellipse(cx, cy + artR * 0.9, artR * 0.8, artR * 0.17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(cx, cy);
  drawPeach(ctx, { r: artR, press: 0, crustAlpha: 1, coreAlpha: 0 });
  ctx.restore();

  // 小装饰
  sparkle(ctx, 150, 600, 20, '#FFE49A');
  sparkle(ctx, 946, 640, 16, '#FFFFFF');
  sparkle(ctx, 926, 1020, 14, '#FFF2B8');
  sparkle(ctx, 168, 1030, 12, '#FFFFFF');

  // 底部信息牌
  const plateX = 76;
  const plateY = 1114;
  const plateW = W - 152;
  const plateH = 172;
  ctx.save();
  ctx.shadowColor = 'rgba(150, 95, 35, 0.16)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 8;
  rr(ctx, plateX, plateY, plateW, plateH, 44);
  ctx.fillStyle = 'rgba(255, 252, 245, 0.95)';
  ctx.fill();
  ctx.restore();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = fontOf(44, 700, 'sans');
  ctx.fillStyle = T.accentDeep;
  ctx.fillText(model.note, plateX + 48, plateY + 82);

  ctx.font = fontOf(28, 500, 'sans');
  ctx.fillStyle = T.inkSoft;
  ctx.fillText(model.footer, plateX + 48, plateY + 132);

  // 右下角的“来听个响”
  ctx.font = fontOf(28, 600, 'sans');
  ctx.fillStyle = T.accentDeep;
  ctx.textAlign = 'right';
  const chipW = measure(ctx, '来听个响', 28, 600) + 56;
  ctx.save();
  rr(ctx, plateX + plateW - chipW - 40, plateY + 96, chipW, 54, 27);
  ctx.fillStyle = T.soft;
  ctx.fill();
  ctx.restore();
  ctx.fillText('来听个响', plateX + plateW - 68, plateY + 133);
}

module.exports = { CARD_W, CARD_H, buildShareCardModel, drawCard };
