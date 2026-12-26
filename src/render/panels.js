/**
 * 弹层：启动页（健康游戏忠告 + 软著登记号）、怎么玩、分享卡。
 * 画布没有 DOM 弹层，所以每层都是「全屏遮罩 + 圆角卡片 + 自算按钮热区」。
 * 所有按钮热区 ≥ 44，且与底栏按钮不重叠。
 */

const { THEME: T, fontOf } = require('./theme.js');
const { rr, drawText, wrapText, measure } = require('./hud.js');
const { drawPeach } = require('./peach.js');
const { drawCard, CARD_W, CARD_H } = require('./sharecard.js');

const HEALTH_TEXT = '抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。';

function sheetRect(L, topRatio = 0.14, heightRatio = 0.74) {
  const m = L.compact ? 10 : 16;
  const w = Math.min(L.W - m * 2, 560);
  return { x: (L.W - w) / 2, y: L.H * topRatio, w, h: L.H * heightRatio };
}

function overlay(ctx, L, alpha = 0.42) {
  ctx.fillStyle = `rgba(62, 45, 39, ${alpha})`;
  ctx.fillRect(0, 0, L.W, L.H);
}

function closeButton(rect) {
  return { x: rect.x + rect.w - 54, y: rect.y + 10, w: 44, h: 44 };
}

function drawClose(ctx, b, pressed) {
  ctx.save();
  if (pressed) ctx.globalAlpha = 0.6;
  rr(ctx, b.x, b.y, b.w, b.h, b.h / 2);
  ctx.fillStyle = T.paperWarm;
  ctx.fill();
  ctx.strokeStyle = T.inkSoft;
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  ctx.beginPath();
  ctx.moveTo(cx - 7, cy - 7);
  ctx.lineTo(cx + 7, cy + 7);
  ctx.moveTo(cx + 7, cy - 7);
  ctx.lineTo(cx - 7, cy + 7);
  ctx.stroke();
  ctx.restore();
}

function drawPrimaryButton(ctx, rect, label, pressed) {
  ctx.save();
  if (pressed) {
    ctx.translate(rect.x + rect.w / 2, rect.y + rect.h / 2);
    ctx.scale(0.97, 0.97);
    ctx.translate(-(rect.x + rect.w / 2), -(rect.y + rect.h / 2));
  }
  rr(ctx, rect.x, rect.y, rect.w, rect.h, rect.h / 2);
  ctx.fillStyle = T.dark;
  ctx.fill();
  drawText(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 5.5, { size: 15, weight: 700, color: T.cream, align: 'center' });
  ctx.restore();
}

function drawGhostButton(ctx, rect, label, pressed) {
  ctx.save();
  if (pressed) ctx.globalAlpha = 0.7;
  rr(ctx, rect.x, rect.y, rect.w, rect.h, rect.h / 2);
  ctx.fillStyle = T.paperWarm;
  ctx.fill();
  ctx.strokeStyle = T.cardLine;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  drawText(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 5.5, { size: 15, weight: 600, color: T.ink, align: 'center' });
  ctx.restore();
}

/* ------------------------------ 启动页 ------------------------------ */

function startButton(L) {
  const w = Math.min(260, L.W - 2 * L.pad - 24);
  const h = 52;
  return { x: (L.W - w) / 2, y: L.H - L.safeBottom - 26 - h, w, h };
}

function drawStart(ctx, L, { copyrightNo = '', pressed = false, time = 0 } = {}) {
  const g = ctx.createLinearGradient(0, 0, 0, L.H);
  g.addColorStop(0, T.paper);
  g.addColorStop(1, T.paperWarm);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, L.W, L.H);

  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(L.W * 0.85, L.H * 0.12, L.W * 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const button = startButton(L);
  const btnTop = button.y;

  // 桃桃
  const artR = Math.max(52, Math.min(84, L.W * 0.2));
  const artCy = Math.max(L.titleY + 96 + artR * 0.2, btnTop - 300);
  ctx.save();
  ctx.translate(L.W / 2, Math.min(artCy, btnTop - artR - 150));
  ctx.scale(1 + Math.sin(time * 1.6) * 0.01, 1 - Math.sin(time * 1.6) * 0.012);
  drawPeach(ctx, { r: artR, press: 0, crustAlpha: 1, coreAlpha: 0 });
  ctx.restore();

  // 标题
  drawText(ctx, '脆皮捏捏', L.W / 2, L.titleY + 8, { size: L.compact ? 32 : 38, weight: 700, color: T.ink, align: 'center', family: 'display' });
  drawText(ctx, '敲开糖壳，咔嚓一下', L.W / 2, L.titleY + (L.compact ? 34 : 40), { size: L.compact ? 13 : 14, weight: 500, color: T.inkSoft, align: 'center' });

  // 健康游戏忠告（自审标准：游戏开始前在显著位置全文登载）
  const boxW = Math.min(L.W - L.pad * 2 - 8, 540);
  const textSize = L.compact ? 12 : 13;
  const lineH = L.compact ? 19 : 21;
  const innerW = boxW - 36;
  ctx.save();
  ctx.font = fontOf(textSize, 500);
  const lines = wrapText(ctx, HEALTH_TEXT, innerW, textSize, 500);
  ctx.restore();
  const boxH = 34 + lines.length * lineH + 14;
  const boxX = (L.W - boxW) / 2;
  const boxY = btnTop - 22 - boxH;

  rr(ctx, boxX, boxY, boxW, boxH, 20);
  ctx.fillStyle = T.card;
  ctx.fill();
  ctx.strokeStyle = T.cardLine;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  drawText(ctx, '健康游戏忠告', L.W / 2, boxY + 26, { size: L.compact ? 13 : 14, weight: 700, color: T.ink, align: 'center' });
  lines.forEach((line, i) => {
    drawText(ctx, line, L.W / 2, boxY + 34 + (i + 1) * lineH - 3, { size: textSize, weight: 500, color: T.inkSoft, align: 'center' });
  });

  // 软著登记号（配置了才显示；提审前填写 src/config.js）
  if (copyrightNo) {
    drawText(ctx, `软著登记号：${copyrightNo}`, L.W / 2, boxY - 14, { size: 11, weight: 500, color: T.inkFaint, align: 'center' });
  }
  drawText(ctx, '本游戏适合全年龄 · 不收集个人信息', L.W / 2, boxY - (copyrightNo ? 32 : 14), { size: 11, weight: 500, color: T.inkFaint, align: 'center' });

  drawPrimaryButton(ctx, button, '开始捏捏', pressed);
}

/* ------------------------------ 怎么玩 ------------------------------ */

const HELP_STEPS = [
  ['敲', '按住糖壳，或者连点几下', '每按一下 +20 压力，按住每秒 +62；两根手指一起按，快 1.8 倍。连点 5 下，或按住约 1.3 秒，糖壳就碎。'],
  ['裂', '三级裂纹', '压力到 25、50、75，裂缝从手指下面一级一级爬开，每升一级轻震一下、响一声。'],
  ['碎', '咔嚓碎开', '压力满 100，糖壳碎开、壳片飞出，今日脆响 +1 只；露出来的软芯桃气包还能继续揉。'],
  ['续', '再来一只', '点「再来一只」重新裹壳。今日 10 只满格，满格后还能继续敲；过了本机零点今日清零，累计留下。'],
];

let cachedHelp = null;

/** 按内容量算“怎么玩”弹层高度：内容少就不留大片空白，内容多也不超出屏幕。 */
function layoutHelp(ctx, L) {
  const m = L.compact ? 10 : 16;
  const w = Math.min(L.W - m * 2, 560);
  const colX = 22 + 46;
  const textW = w - 22 - colX;
  const size = L.compact ? 12 : 13;
  const lineH = L.compact ? 18 : 20;
  const titleSize = L.compact ? 14 : 15;

  const items = [];
  let contentH = 0;
  for (const [badge, title, body] of HELP_STEPS) {
    const lines = wrapText(ctx, body, textW, size, 500);
    items.push({ badge, title, lines });
    contentH += titleSize + 5 + lines.length * lineH + (L.compact ? 6 : 10);
  }

  const headerH = 78;
  const footerH = 20 + 48 + 26;
  const maxH = L.H - (L.compact ? 16 : 48) - L.safeBottom;
  const sheetH = Math.min(maxH, headerH + contentH + footerH);
  const sheetY = Math.max(L.safeTop + 6, (L.H - sheetH) / 2);
  const sheet = { x: (L.W - w) / 2, y: sheetY, w, h: sheetH };
  const primary = { x: sheet.x + 24, y: sheet.y + sheet.h - 24 - 48, w: sheet.w - 48, h: 48 };
  return { sheet, close: closeButton(sheet), primary, items, colX: sheet.x + colX, textW, size, lineH, titleSize };
}

function drawHelp(ctx, L, { pressed = '' } = {}) {
  overlay(ctx, L);
  const lay = layoutHelp(ctx, L);
  cachedHelp = lay;
  const { sheet, close, primary, items } = lay;

  ctx.save();
  ctx.shadowColor = 'rgba(40, 24, 12, 0.25)';
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = 10;
  rr(ctx, sheet.x, sheet.y, sheet.w, sheet.h, 28);
  ctx.fillStyle = T.card;
  ctx.fill();
  ctx.restore();

  // 顶部抓条
  rr(ctx, L.W / 2 - 22, sheet.y + 9, 44, 5, 2.5);
  ctx.fillStyle = T.cardLine;
  ctx.fill();

  const left = sheet.x + 22;
  drawText(ctx, '怎么玩', left, sheet.y + 52, { size: 22, weight: 700, color: T.ink, family: 'display' });
  drawText(ctx, '敲开糖壳，再揉软芯', left + measure(ctx, '怎么玩', 22, 700, 'display') + 10, sheet.y + 51, { size: 12, weight: 500, color: T.inkSoft });
  drawClose(ctx, close, pressed === 'close');

  let y = sheet.y + 78;
  for (const item of items) {
    ctx.beginPath();
    ctx.arc(left + 15, y + 14, 16, 0, Math.PI * 2);
    ctx.fillStyle = T.butter;
    ctx.fill();
    drawText(ctx, item.badge, left + 15, y + 19.5, { size: 14, weight: 700, color: T.ink, align: 'center' });

    drawText(ctx, item.title, lay.colX, y + 11, { size: lay.titleSize, weight: 700, color: T.ink });
    y += lay.titleSize + 5;
    for (const line of item.lines) {
      drawText(ctx, line, lay.colX, y + lay.size, { size: lay.size, weight: 500, color: T.inkSoft });
      y += lay.lineH;
    }
    y += L.compact ? 6 : 10;
  }

  drawText(ctx, '不登录、不收集个人信息；记录只存在这台设备。', left, primary.y - 12, { size: L.compact ? 11 : 12, weight: 500, color: T.inkFaint });
  drawPrimaryButton(ctx, primary, '知道啦', pressed === 'primary');
}

function helpHit(L, x, y) {
  const { close, primary } = cachedHelp || { close: { x: 0, y: 0, w: 0, h: 0 }, primary: { x: 0, y: 0, w: 0, h: 0 } };
  const inRect = (r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  if (inRect(close)) return 'close';
  if (inRect(primary)) return 'primary';
  return 'outside';
}

/* ------------------------------ 分享卡 ------------------------------ */

function shareLayout(L) {
  const sheet = sheetRect(L, L.compact ? 0.05 : 0.07, L.compact ? 0.9 : 0.86);
  const inner = sheet.w - 48;
  // 卡片预览 4:5，放在标题下面、按钮上面
  const btnH = 46;
  const btnY = sheet.y + sheet.h - 22 - btnH;
  const topY = sheet.y + 76;
  const availH = btnY - 34 - topY;
  const cardW = Math.min(inner, availH * (CARD_W / CARD_H));
  const cardH = cardW * (CARD_H / CARD_W);
  const card = { x: sheet.x + (sheet.w - cardW) / 2, y: topY + Math.max(0, (availH - cardH) / 2), w: cardW, h: cardH };
  const gap = 10;
  const half = (inner - gap) / 2;
  return {
    sheet,
    close: closeButton(sheet),
    card,
    save: { x: sheet.x + 24, y: btnY, w: half, h: btnH },
    share: { x: sheet.x + 24 + half + gap, y: btnY, w: half, h: btnH },
  };
}

function drawShare(ctx, L, { model = null, pressed = '', busy = false, note = '' } = {}) {
  overlay(ctx, L);
  const { sheet, close, card, save, share } = shareLayout(L);

  ctx.save();
  ctx.shadowColor = 'rgba(40, 24, 12, 0.25)';
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = 10;
  rr(ctx, sheet.x, sheet.y, sheet.w, sheet.h, 28);
  ctx.fillStyle = T.card;
  ctx.fill();
  ctx.restore();

  rr(ctx, L.W / 2 - 22, sheet.y + 9, 44, 5, 2.5);
  ctx.fillStyle = T.cardLine;
  ctx.fill();

  drawText(ctx, '今日脆响分享卡', sheet.x + 22, sheet.y + 52, { size: 20, weight: 700, color: T.ink, family: 'display' });
  drawClose(ctx, close, pressed === 'close');

  // 卡片预览：同一份 drawCard 按比例缩进面板
  ctx.save();
  rr(ctx, card.x, card.y, card.w, card.h, 16);
  ctx.clip();
  ctx.translate(card.x, card.y);
  ctx.scale(card.w / CARD_W, card.h / CARD_H);
  if (model) drawCard(ctx, model);
  ctx.restore();
  ctx.save();
  rr(ctx, card.x, card.y, card.w, card.h, 16);
  ctx.strokeStyle = 'rgba(138, 74, 18, 0.18)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  if (note) {
    drawText(ctx, note, L.W / 2, save.y - 14, { size: 12, weight: 500, color: busy ? T.accentDeep : T.inkFaint, align: 'center' });
  }

  drawPrimaryButton(ctx, save, busy ? '正在保存…' : '保存到相册', pressed === 'save');
  drawGhostButton(ctx, share, '分享给朋友', pressed === 'share');
}

function shareHit(L, x, y) {
  const { close, save, share } = shareLayout(L);
  const inRect = (r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  if (inRect(close)) return 'close';
  if (inRect(save)) return 'save';
  if (inRect(share)) return 'share';
  return 'outside';
}

module.exports = {
  shareLayout,
  layoutHelp,
  HEALTH_TEXT,
  HELP_STEPS,
  sheetRect,
  startButton,
  drawStart,
  drawHelp,
  helpHit,
  drawShare,
  shareHit,
  drawPrimaryButton,
  drawGhostButton,
};
