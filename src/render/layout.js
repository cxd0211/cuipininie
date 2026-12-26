/**
 * 竖屏布局（纯函数，可在 Node 里断言）。
 * 输入屏幕逻辑尺寸 + 安全区 + 右上角胶囊；输出所有可点区域与舞台几何。
 * 设计约束：任何机型上按钮高度 ≥ 44、舞台可点区足够大、标题不压胶囊、元素不出屏。
 */

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

function computeLayout({ width: W, height: H, safeTop = 0, safeBottom = 0, capsule = null }) {
  const compact = H < 640;
  // 平板/宽屏：内容按 540 宽居中成一列，避免统计卡和按钮被拉成一整条。
  const contentW = Math.min(W, 540);
  const side = (W - contentW) / 2;
  const pad = contentW < 360 ? 14 : 18;
  const capBottom = capsule ? Number(capsule.bottom) || 0 : 0;

  // 标题区：低于状态栏，也低于右上角胶囊。
  const headerTop = Math.max(safeTop + (compact ? 8 : 12), capBottom + 6);
  const titleSize = compact ? 22 : 26;
  const titleY = headerTop + Math.round(titleSize * 0.86);
  const subSize = compact ? 12 : 13;
  const subY = titleY + (compact ? 17 : 20);

  // 统计卡
  const cardY = subY + (compact ? 10 : 16);
  const cardH = compact ? 74 : 92;
  const card = { x: side + pad, y: cardY, w: contentW - pad * 2, h: cardH };

  // 底部三个按钮
  const gap = 8;
  const actionsH = compact ? 44 : 48;
  const actionsY = H - safeBottom - (compact ? 10 : 16) - actionsH;
  const btnW = (card.w - gap * 2) / 3;
  const actions = [
    { id: 'share', x: card.x, y: actionsY, w: btnW, h: actionsH },
    { id: 'help', x: card.x + (btnW + gap), y: actionsY, w: btnW, h: actionsH },
    { id: 'sound', x: card.x + (btnW + gap) * 2, y: actionsY, w: btnW, h: actionsH },
  ];

  // 舞台区域
  const regionTop = cardY + cardH + (compact ? 4 : 10);
  const regionBottom = actionsY - (compact ? 6 : 10);
  const regionH = Math.max(120, regionBottom - regionTop);
  const cx = W / 2;
  const cy = regionTop + regionH * (compact ? 0.44 : 0.46);
  const r = Math.max(48, Math.min(W * 0.33, regionH * 0.3, 136));

  const padW = Math.min(r * 3.05, contentW - pad * 2);
  const padH = Math.min(r * 2.95, regionH * 0.86);
  const stage = { x: cx - padW / 2, y: cy - padH / 2, w: padW, h: padH, cx, cy, r };

  // 按压热区：横向整屏，纵向覆盖舞台垫（不压到按钮）
  const hitTop = Math.max(regionTop, stage.y - 6);
  const hitBottom = Math.min(regionBottom, stage.y + stage.h + 6);
  const hit = { x: side, y: hitTop, w: contentW, h: Math.max(120, hitBottom - hitTop) };

  // 提示 / “再来一只”槽位（二者共用，省高度）
  const slotY = clamp(stage.y + stage.h + 22, regionTop + 24, regionBottom - 24);
  const recoat = { x: cx - 94, y: slotY - 22, w: 188, h: 44 };

  return {
    W, H, pad, compact, safeTop, safeBottom, capsule,
    headerTop, titleSize, titleY, subSize, subY,
    card, actions, actionsH,
    regionTop, regionBottom, regionH,
    stage, hit, slotY, recoat,
  };
}

/** 通用命中：rect = {x,y,w,h}，点 (px,py) 是否在内（可带额外边距）。 */
function hitRect(rect, px, py, grow = 0) {
  if (!rect) return false;
  return px >= rect.x - grow && px <= rect.x + rect.w + grow && py >= rect.y - grow && py <= rect.y + rect.h + grow;
}

module.exports = { computeLayout, hitRect, clamp };
