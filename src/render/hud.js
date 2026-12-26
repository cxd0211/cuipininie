/**
 * HUD 绘制：背景、标题、今日脆响卡、舞台软垫、提示 / 再来一只、底部按钮、吐司提示。
 * 全部用 Canvas 2D 画，只读 layout 与 game 给的状态，不存任何业务状态。
 */

const { THEME: T, fontOf } = require('./theme.js');

function rr(ctx, x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawText(ctx, text, x, y, { size = 14, weight = 500, color = T.ink, align = 'left', baseline = 'alphabetic', family = 'sans', alpha = 1 } = {}) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.font = fontOf(size, weight, family);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillText(String(text), x, y);
  ctx.restore();
}

/** 按宽度折行（中英文混排：优先在空格处断，否则逐字断）。返回行数组。 */
function wrapText(ctx, text, maxWidth, size, weight = 500, family = 'sans') {
  ctx.save();
  ctx.font = fontOf(size, weight, family);
  const lines = [];
  const paragraphs = String(text).split('\n');
  for (const para of paragraphs) {
    let line = '';
    for (const ch of para) {
      const next = line + ch;
      if (line && ctx.measureText(next).width > maxWidth) {
        lines.push(line);
        line = ch;
      } else {
        line = next;
      }
    }
    lines.push(line);
  }
  ctx.restore();
  return lines;
}

/* ---------------------------- 背景 ---------------------------- */

function drawBackground(ctx, L, time = 0) {
  const g = ctx.createLinearGradient(0, 0, 0, L.H);
  g.addColorStop(0, T.paper);
  g.addColorStop(0.55, '#FFF3E2');
  g.addColorStop(1, T.paperWarm);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, L.W, L.H);

  // 两团柔光（缓慢呼吸）
  const drift = Math.sin(time * 0.35) * 6;
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(L.W * 0.86 + drift, L.H * 0.16, L.W * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.32;
  ctx.fillStyle = T.glow;
  ctx.beginPath();
  ctx.arc(L.W * 0.06 - drift, L.H * 0.92, L.W * 0.36, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 细小的糖霜点阵
  ctx.save();
  ctx.fillStyle = 'rgba(138, 74, 18, 0.09)';
  const step = 26;
  for (let y = 70; y < L.H * 0.42; y += step) {
    for (let x = 14 + ((Math.floor(y / step) % 2) * 13); x < L.W; x += step) {
      ctx.beginPath();
      ctx.arc(x, y, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/* ---------------------------- 标题 ---------------------------- */

function drawHeader(ctx, L, { title = '脆皮捏捏', subtitle = '咔嚓一下，烦恼碎掉。' } = {}) {
  drawText(ctx, title, L.pad + 2, L.titleY, { size: L.titleSize, weight: 700, color: T.ink, family: 'display' });
  drawText(ctx, subtitle, L.pad + 2, L.subY, { size: L.subSize, weight: 500, color: T.inkSoft });

  // 标题右侧的小贴纸（小屏省略，避免压到胶囊）
  if (!L.compact) {
    const w = 74;
    const x = L.pad + 2 + measure(ctx, title, L.titleSize, 700, 'display') + 10;
    const y = L.titleY - L.titleSize * 0.72;
    if (!L.capsule || x + w < L.capsule.left - 8) {
      ctx.save();
      ctx.translate(x + w / 2, y + 11);
      ctx.rotate(-4 * Math.PI / 180);
      rr(ctx, -w / 2, -11, w, 22, 11);
      ctx.fillStyle = T.butter;
      ctx.fill();
      ctx.restore();
      drawText(ctx, '解压小游戏', x + w / 2, y + 15.5, { size: 11, weight: 600, color: T.ink, align: 'center' });
    }
  }
}

function measure(ctx, text, size, weight = 500, family = 'sans') {
  ctx.save();
  ctx.font = fontOf(size, weight, family);
  const w = ctx.measureText(String(text)).width;
  ctx.restore();
  return w;
}

/* ---------------------------- 今日脆响卡 ---------------------------- */

function drawStatCard(ctx, L, data) {
  const { card } = L;
  const compact = L.compact;
  const { today = 0, total = 0, dateChip = '', goal = 10, percent = 0, full = false, pulse = 0 } = data || {};

  // 卡片底
  ctx.save();
  ctx.shadowColor = 'rgba(150, 95, 35, 0.14)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  rr(ctx, card.x, card.y, card.w, card.h, 24);
  ctx.fillStyle = T.card;
  ctx.fill();
  ctx.restore();
  rr(ctx, card.x, card.y, card.w, card.h, 24);
  ctx.strokeStyle = T.cardLine;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const left = card.x + 18;
  const right = card.x + card.w - 18;
  const kickerY = card.y + (compact ? 22 : 26);

  drawText(ctx, '今日脆响', left, kickerY, { size: compact ? 12 : 13, weight: 600, color: T.inkSoft });
  const kickerW = measure(ctx, '今日脆响', compact ? 12 : 13, 600);
  drawText(ctx, full ? '已满格' : `目标 ${goal} 只`, left + kickerW + 8, kickerY, {
    size: compact ? 11 : 12, weight: 500, color: full ? T.accentDeep : T.inkFaint,
  });

  // 日期角标
  const chipW = 52;
  const chipH = 22;
  const chipX = right - chipW;
  const chipY = kickerY - 15;
  rr(ctx, chipX, chipY, chipW, chipH, 11);
  ctx.fillStyle = T.soft;
  ctx.fill();
  drawText(ctx, dateChip || '--.--', chipX + chipW / 2, chipY + 15.5, { size: 12, weight: 600, color: T.accentDeep, align: 'center' });

  // 大数字
  const numY = card.y + card.h - (compact ? 26 : 28);
  const numSize = compact ? 32 : 38;
  const numText = String(today);
  const numW = measure(ctx, numText, numSize, 700, 'display');
  const scale = 1 + Math.min(0.25, pulse) * 0.18;
  ctx.save();
  ctx.translate(left, numY - numSize * 0.36);
  ctx.scale(scale, scale);
  drawText(ctx, numText, 0, numSize * 0.36, { size: numSize, weight: 700, color: full ? T.accentDeep : T.ink, family: 'display' });
  ctx.restore();

  const unitX = left + numW * scale + 6;
  drawText(ctx, '只', unitX, numY, { size: compact ? 13 : 15, weight: 600, color: T.inkSoft });
  drawText(ctx, `/ ${goal}`, unitX + (compact ? 19 : 22), numY, { size: compact ? 11 : 13, weight: 500, color: T.inkFaint });

  // 右侧累计（与数字同一行，靠右）
  drawText(ctx, `累计 ${total} 只`, right, numY - 4, { size: compact ? 12 : 13, weight: 600, color: T.inkSoft, align: 'right' });

  // 进度条
  const barX = left;
  const barW = card.w - 36;
  const barH = 8;
  const barY = card.y + card.h - (compact ? 11 : 13);
  rr(ctx, barX, barY, barW, barH, 4);
  ctx.fillStyle = '#F6E8D3';
  ctx.fill();
  const fillW = Math.max(today > 0 ? barH : 0, (barW * Math.max(0, Math.min(100, percent))) / 100);
  if (fillW > 0) {
    rr(ctx, barX, barY, fillW, barH, 4);
    const g = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    g.addColorStop(0, T.butter);
    g.addColorStop(1, T.accent);
    ctx.fillStyle = g;
    ctx.fill();
  }
}

/* ---------------------------- 舞台软垫 ---------------------------- */

function drawStagePad(ctx, L, { pulse = 0, time = 0 } = {}) {
  const st = L.stage;
  const rad = Math.min(st.w, st.h) * 0.36;
  const g = ctx.createLinearGradient(st.x, st.y, st.x + st.w, st.y + st.h);
  g.addColorStop(0, T.stageA);
  g.addColorStop(1, T.stageB);

  ctx.save();
  ctx.shadowColor = 'rgba(214, 150, 60, 0.25)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 10;
  rr(ctx, st.x, st.y, st.w, st.h, rad);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();

  // 内缘
  ctx.save();
  rr(ctx, st.x + 1, st.y + 1, st.w - 2, st.h - 2, rad);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // 左上高光
  ctx.save();
  rr(ctx, st.x, st.y, st.w, st.h, rad);
  ctx.clip();
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.ellipse(st.x + st.w * 0.28, st.y + st.h * 0.1, st.w * 0.36, st.h * 0.14, -0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 小贴纸：咔嚓！ / Q 弹
  const t = time * 1.2;
  ctx.save();
  ctx.translate(st.x + st.w * 0.14, st.y + st.h * 0.16 + Math.sin(t) * 1.5);
  ctx.rotate(-9 * Math.PI / 180);
  rr(ctx, -30, -13, 60, 26, 13);
  ctx.fillStyle = T.white;
  ctx.fill();
  ctx.strokeStyle = 'rgba(214, 150, 60, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  drawText(ctx, '咔嚓!', 0, 4.5, { size: 12, weight: 700, color: T.accentDeep, align: 'center' });
  ctx.restore();

  ctx.save();
  ctx.translate(st.x + st.w * 0.87, st.y + st.h * 0.82 - Math.sin(t + 1) * 1.5);
  ctx.rotate(7 * Math.PI / 180);
  rr(ctx, -22, -12, 44, 24, 12);
  ctx.fillStyle = T.butter;
  ctx.fill();
  drawText(ctx, '脆!', 0, 4, { size: 12, weight: 700, color: T.ink, align: 'center' });
  ctx.restore();

  // 小星点
  const spark = (x, y, r, a) => {
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r, y);
    ctx.quadraticCurveTo(x, y, x, y - r);
    ctx.fill();
    ctx.restore();
  };
  const tw = 0.6 + 0.4 * Math.sin(time * 2.2);
  spark(st.x + st.w * 0.9, st.y + st.h * 0.13, 7, tw * 0.9);
  spark(st.x + st.w * 0.08, st.y + st.h * 0.62, 5, (1 - tw) * 0.8 + 0.2);
  spark(st.x + st.w * 0.72, st.y + st.h * 0.93, 4, tw * 0.7);
}

/** 桃桃脚下的影子：压得越深越扁越宽。 */
function drawShadow(ctx, L, press = 0) {
  const st = L.stage;
  const k = Math.max(0, Math.min(1.2, press));
  const rx = st.r * (0.68 + k * 0.16);
  const ry = st.r * (0.13 - k * 0.03);
  const cy = st.cy + st.r * (0.88 - k * 0.04);
  const g = ctx.createRadialGradient(st.cx, cy, 0, st.cx, cy, Math.max(rx, 1));
  g.addColorStop(0, 'rgba(140, 88, 30, 0.26)');
  g.addColorStop(0.7, 'rgba(140, 88, 30, 0.12)');
  g.addColorStop(1, 'rgba(140, 88, 30, 0)');
  ctx.save();
  ctx.translate(st.cx, cy);
  ctx.scale(1, Math.max(0.2, ry / Math.max(rx, 1)));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(rx, 1), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/* ---------------------------- 提示 / 再来一只 ---------------------------- */

function drawHint(ctx, L, { main = '', sub = '', alpha = 1 } = {}) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  drawText(ctx, main, L.W / 2, L.slotY - (L.compact ? 4 : 6), { size: L.compact ? 14 : 16, weight: 600, color: T.ink, align: 'center' });
  if (sub) {
    drawText(ctx, sub, L.W / 2, L.slotY + (L.compact ? 14 : 16), { size: L.compact ? 11 : 12, weight: 500, color: T.inkSoft, align: 'center' });
  }
  ctx.restore();
}

function drawRecoat(ctx, L, { alpha = 1, pressed = false, pulse = 0 } = {}) {
  if (alpha <= 0.01) return;
  const b = L.recoat;
  ctx.save();
  ctx.globalAlpha = alpha;
  const s = pressed ? 0.96 : 1 + Math.sin(pulse * Math.PI) * 0.02;
  ctx.translate(b.x + b.w / 2, b.y + b.h / 2);
  ctx.scale(s, s);
  ctx.translate(-(b.x + b.w / 2), -(b.y + b.h / 2));

  ctx.save();
  ctx.shadowColor = 'rgba(140, 88, 30, 0.22)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 4;
  rr(ctx, b.x, b.y, b.w, b.h, b.h / 2);
  ctx.fillStyle = T.dark;
  ctx.fill();
  ctx.restore();

  // 环形箭头
  const ix = b.x + 30;
  const iy = b.y + b.h / 2;
  ctx.strokeStyle = T.cream;
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(ix, iy, 7.5, -1.9, 2.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(ix + 5.5, iy - 9);
  ctx.lineTo(ix + 7.5, iy - 3.5);
  ctx.lineTo(ix + 2, iy - 3);
  ctx.stroke();

  drawText(ctx, '再来一只', b.x + 52, b.y + b.h / 2 + 5.5, { size: 15, weight: 700, color: T.cream });
  ctx.restore();
}

/* ---------------------------- 底部按钮 ---------------------------- */

function drawActionButton(ctx, rect, { label, icon, pressed = false, badge = '' }) {
  ctx.save();
  if (pressed) {
    ctx.translate(rect.x + rect.w / 2, rect.y + rect.h / 2);
    ctx.scale(0.96, 0.96);
    ctx.translate(-(rect.x + rect.w / 2), -(rect.y + rect.h / 2));
  }
  rr(ctx, rect.x, rect.y, rect.w, rect.h, rect.h / 2);
  ctx.fillStyle = pressed ? '#F3E3CB' : T.card;
  ctx.fill();
  ctx.strokeStyle = T.cardLine;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const cy = rect.y + rect.h / 2;
  const iconSize = 18;
  const labelSize = 14;
  const labelW = measure(ctx, label, labelSize, 600);
  const total = iconSize + 6 + labelW;
  const startX = rect.x + (rect.w - total) / 2;

  drawIcon(ctx, icon, startX + iconSize / 2, cy, iconSize, badge);
  drawText(ctx, label, startX + iconSize + 6, cy + 5, { size: labelSize, weight: 600, color: T.ink });
  ctx.restore();
}

function drawIcon(ctx, icon, cx, cy, size, badge) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = T.ink;
  ctx.fillStyle = T.ink;
  ctx.lineWidth = 1.9;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const h = size / 2;

  if (icon === 'share') {
    // 一张圆角卡片 + 小闪光
    rr(ctx, -h, -h + 1, size, size - 2, 4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-h + 5.5, -h + 6.5, 1.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-h + 1.5, h - 4.5);
    ctx.lineTo(-1, -1.5);
    ctx.lineTo(3.5, 3);
    ctx.lineTo(7.5, -0.5);
    ctx.lineTo(h - 1, h - 4.5);
    ctx.stroke();
  } else if (icon === 'help') {
    ctx.beginPath();
    ctx.arc(0, 0, h - 0.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = fontOf(13, 700, 'sans');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 0.8);
  } else if (icon === 'sound') {
    ctx.beginPath();
    ctx.moveTo(-h + 2, -3.5);
    ctx.lineTo(-h + 5.5, -3.5);
    ctx.lineTo(-h + 10, -h + 1.5);
    ctx.lineTo(-h + 10, h - 1.5);
    ctx.lineTo(-h + 5.5, 3.5);
    ctx.lineTo(-h + 2, 3.5);
    ctx.closePath();
    ctx.fill();
    if (badge === 'on') {
      ctx.beginPath();
      ctx.arc(-h + 9, 0, 4.6, -0.9, 0.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-h + 9, 0, 8.2, -0.9, 0.9);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(-h + 12, -5);
      ctx.lineTo(h - 1, 5);
      ctx.moveTo(h - 1, -5);
      ctx.lineTo(-h + 12, 5);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/* ---------------------------- 吐司与浮字 ---------------------------- */

function drawToast(ctx, L, toast) {
  if (!toast || toast.alpha <= 0.01) return;
  const text = toast.text;
  const size = L.compact ? 13 : 14;
  const w = Math.min(L.W - 40, measure(ctx, text, size, 600) + 36);
  const h = 40;
  const x = (L.W - w) / 2;
  const y = L.actions[0].y - h - 16;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, toast.alpha));
  rr(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = 'rgba(62, 45, 39, 0.92)';
  ctx.fill();
  drawText(ctx, text, L.W / 2, y + h / 2 + 5, { size, weight: 600, color: T.cream, align: 'center' });
  ctx.restore();
}

/** 模拟胶囊占位（仅浏览器预览用；真机由宿主绘制，游戏只避让）。 */
function drawCapsulePlaceholder(ctx, L) {
  const cap = L.capsule;
  if (!cap) return;
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.setLineDash([5, 4]);
  ctx.strokeStyle = T.inkFaint;
  ctx.lineWidth = 1.2;
  rr(ctx, cap.left, cap.top, cap.width, cap.height, cap.height / 2);
  ctx.stroke();
  ctx.setLineDash([]);
  drawText(ctx, '胶囊区', cap.left + cap.width / 2, cap.top + cap.height / 2 + 4, { size: 10, weight: 500, color: T.inkFaint, align: 'center' });
  ctx.restore();
}

module.exports = {
  rr,
  drawText,
  wrapText,
  measure,
  drawBackground,
  drawHeader,
  drawStatCard,
  drawStagePad,
  drawShadow,
  drawHint,
  drawRecoat,
  drawActionButton,
  drawIcon,
  drawToast,
  drawCapsulePlaceholder,
};
