/**
 * 糖壳桃桃（脆壳）与桃气包（软芯）的 Canvas 2D 手绘。
 * 造型、配色与阴影全部沿用 H5 原型的 320×320 SVG 坐标，逐条改写成画布路径，
 * 所以小游戏里是同一只桃桃，只是不再用 SVG/DOM。
 *
 * 约定：调用前把坐标系移到“桃桃中心”，并做好按压形变（translate/rotate/scale）；
 * 本文件内部再缩放 s = r / 160、平移 (-160,-160)，于是所有路径都能照抄 320 画板坐标。
 */

const INK = '#4A342E';
const MOUTH = { crust: '#8F4C1C', core: '#9E4F5D' };

const BODY = [
  ['M', 160, 96],
  ['C', 143, 66, 111, 52, 86, 60],
  ['C', 52, 70, 44, 108, 52, 150],
  ['C', 60, 196, 97, 240, 144, 270],
  ['C', 153, 277, 167, 277, 176, 270],
  ['C', 223, 240, 260, 196, 268, 150],
  ['C', 276, 108, 268, 70, 234, 60],
  ['C', 209, 52, 177, 66, 160, 96],
  ['Z'],
];

function traceBody(ctx) {
  ctx.beginPath();
  ctx.moveTo(160, 96);
  ctx.bezierCurveTo(143, 66, 111, 52, 86, 60);
  ctx.bezierCurveTo(52, 70, 44, 108, 52, 150);
  ctx.bezierCurveTo(60, 196, 97, 240, 144, 270);
  ctx.bezierCurveTo(153, 277, 167, 277, 176, 270);
  ctx.bezierCurveTo(223, 240, 260, 196, 268, 150);
  ctx.bezierCurveTo(276, 108, 268, 70, 234, 60);
  ctx.bezierCurveTo(209, 52, 177, 66, 160, 96);
  ctx.closePath();
}

function traceStem(ctx) {
  ctx.beginPath();
  ctx.moveTo(154, 98);
  ctx.bezierCurveTo(151, 84, 151, 72, 157, 62);
  ctx.bezierCurveTo(161, 56, 170, 58, 171, 65);
  ctx.bezierCurveTo(172, 77, 169, 87, 166, 98);
  ctx.closePath();
}

function traceLeafRight(ctx) {
  ctx.beginPath();
  ctx.moveTo(164, 73);
  ctx.bezierCurveTo(178, 46, 211, 31, 238, 39);
  ctx.bezierCurveTo(235, 64, 211, 84, 178, 81);
  ctx.bezierCurveTo(171, 80, 166, 77, 164, 73);
  ctx.closePath();
}

function traceLeafLeft(ctx) {
  ctx.beginPath();
  ctx.moveTo(156, 73);
  ctx.bezierCurveTo(146, 52, 123, 41, 101, 47);
  ctx.bezierCurveTo(104, 67, 125, 83, 149, 80);
  ctx.bezierCurveTo(154, 79, 156, 77, 156, 73);
  ctx.closePath();
}

function tracePath(ctx, steps) {
  ctx.beginPath();
  for (const step of steps) {
    const [op, ...n] = step;
    if (op === 'M') ctx.moveTo(n[0], n[1]);
    else if (op === 'L') ctx.lineTo(n[0], n[1]);
    else if (op === 'C') ctx.bezierCurveTo(n[0], n[1], n[2], n[3], n[4], n[5]);
    else if (op === 'Q') ctx.quadraticCurveTo(n[0], n[1], n[2], n[3]);
    else if (op === 'Z') ctx.closePath();
  }
}

/* 渐变只在首次绘制时创建：坐标是 320 画板空间，与每帧的位移/缩放无关。 */
const grads = new Map();

function grad(ctx, name, build) {
  let g = grads.get(name);
  if (!g) {
    g = build(ctx);
    grads.set(name, g);
  }
  return g;
}

function radial(ctx, name, x0, y0, r0, x1, y1, r1, stops) {
  return grad(ctx, name, (c) => {
    const g = c.createRadialGradient(x0, y0, r0, x1, y1, r1);
    for (const [offset, color] of stops) g.addColorStop(offset, color);
    return g;
  });
}

function linear(ctx, name, x0, y0, x1, y1, stops) {
  return grad(ctx, name, (c) => {
    const g = c.createLinearGradient(x0, y0, x1, y1);
    for (const [offset, color] of stops) g.addColorStop(offset, color);
    return g;
  });
}

function ellipse(ctx, x, y, rx, ry, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
}

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

/* 四角星（凹边软糖感） */
function star(ctx, x, y, r, fill, alpha = 1) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = fill;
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

/* 零星糖晶碎粒（无描边小颗粒） */
function sugarBit(ctx, x, y, r, rot, fill = '#FFF7D6', alpha = 0.9) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  ctx.rotate((rot * Math.PI) / 180);
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.62, -r * 0.14);
  ctx.lineTo(r * 0.15, r);
  ctx.lineTo(-r * 0.7, r * 0.28);
  ctx.lineTo(-r * 0.8, -r * 0.52);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/* 带折面的小冰糖块 */
function crystal(ctx, x, y, s = 1, rot = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((rot * Math.PI) / 180);
  ctx.scale(s, s);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3.4;
  ctx.strokeStyle = INK;
  ctx.fillStyle = grad(ctx, 'crystal', (c) => {
    const g = c.createLinearGradient(0, 0, 320, 320);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.55, '#FFF3BD');
    g.addColorStop(1, '#FFD158');
    return g;
  });
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(14, -5);
  ctx.lineTo(8, 14);
  ctx.lineTo(-11, 9);
  ctx.lineTo(-15, -4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  tracePath(ctx, [['M', 0, -18], ['L', 2, -4], ['L', -15, -4], ['Z']]);
  ctx.fill();
  ctx.fillStyle = 'rgba(246,182,63,0.55)';
  tracePath(ctx, [['M', 2, -4], ['L', 14, -5], ['L', 8, 14], ['Z']]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(167,102,34,0.65)';
  ctx.lineWidth = 1.8;
  tracePath(ctx, [['M', 0, -18], ['L', 2, -4], ['L', 8, 14]]);
  ctx.stroke();
  tracePath(ctx, [['M', 2, -4], ['L', -11, 9]]);
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  circle(ctx, -5, -4, 1.8);
  ctx.fill();
  ctx.restore();
}

/* 叶子（带叶脉与高光） */
function leaves(ctx, kind) {
  const palette = kind === 'crust'
    ? { a: ['#EEF6B6', '#A6C861'], b: ['#E8F2AB', '#9EC269'], vein: '#5E7E2E', shine: 0.5 }
    : { a: ['#D0EE9C', '#6DBF83'], b: ['#C8EA94', '#7BC48A'], vein: '#4E875A', shine: 0 };
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.lineWidth = 4.8;
  ctx.strokeStyle = INK;
  ctx.fillStyle = linear(ctx, `leaf-r-${kind}`, 0, 0, 320, 320, [[0, palette.a[0]], [1, palette.a[1]]]);
  traceLeafRight(ctx);
  ctx.fill();
  ctx.stroke();
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = palette.vein;
  tracePath(ctx, [['M', 174, 73], ['C', 190, 61, 209, 51, 228, 45]]);
  ctx.stroke();
  if (palette.shine) {
    ctx.strokeStyle = `rgba(255,251,219,${palette.shine})`;
    ctx.lineWidth = 3.4;
    tracePath(ctx, [['M', 181, 60], ['C', 195, 50, 212, 44, 229, 43]]);
    ctx.stroke();
  }

  ctx.lineWidth = 4.8;
  ctx.strokeStyle = INK;
  ctx.fillStyle = linear(ctx, `leaf-l-${kind}`, 320, 0, 0, 320, [[0, palette.b[0]], [1, palette.b[1]]]);
  traceLeafLeft(ctx);
  ctx.fill();
  ctx.stroke();
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = palette.vein;
  tracePath(ctx, [['M', 148, 74], ['C', 137, 64, 123, 55, 109, 51]]);
  ctx.stroke();
  if (palette.shine) {
    ctx.strokeStyle = `rgba(255,251,219,${palette.shine})`;
    ctx.lineWidth = 3.2;
    tracePath(ctx, [['M', 139, 57], ['C', 128, 52, 117, 51, 109, 52]]);
    ctx.stroke();
  }
}

/* 脸：squint 0 睁眼 → 1 眯成 ^ ^；mouthOpen 0 微笑 → 1 张圆嘴 */
function face(ctx, cx, cy, { squint = 0, mouthOpen = 0, blush = '#FF6C76', blushAlpha = 0.44, kind = 'crust' }) {
  const ll = cx - 37;
  const rr = cx + 37;
  const bl = cx - 66;
  const br = cx + 66;
  const by = cy + 28;
  const s = Math.max(0, Math.min(1, squint));

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (s > 0.62) {
    // 眯成两道弯弯的笑眼
    ctx.strokeStyle = '#3D2B27';
    ctx.lineWidth = 5.6;
    for (const x of [ll, rr]) {
      ctx.beginPath();
      ctx.moveTo(x - 12, cy + 4);
      ctx.quadraticCurveTo(x, cy - 10, x + 12, cy + 4);
      ctx.stroke();
    }
  } else {
    const ry = 12.8 * (1 - 0.45 * s);
    const rx = 9.8 * (1 + 0.18 * s);
    ctx.fillStyle = '#3D2B27';
    for (const x of [ll, rr]) {
      ellipse(ctx, x, cy, rx, ry, 0);
      ctx.fill();
    }
    if (s < 0.4) {
      ctx.fillStyle = '#FFFFFF';
      for (const x of [ll, rr]) {
        circle(ctx, x - 3.5, cy - 4.8, 3.7);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (const x of [ll, rr]) {
        circle(ctx, x + 4.2, cy + 4.4, 1.8);
        ctx.fill();
      }
    }
  }

  // 腮红
  ctx.save();
  ctx.globalAlpha *= blushAlpha + s * 0.16;
  ctx.fillStyle = blush;
  ellipse(ctx, bl, by, 19.5, 10.5, (-8 * Math.PI) / 180);
  ctx.fill();
  ellipse(ctx, br, by, 19.5, 10.5, (8 * Math.PI) / 180);
  ctx.fill();
  ctx.restore();

  // 嘴
  const open = Math.max(0, Math.min(1, mouthOpen));
  if (open < 0.18) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(cx - 12, cy + 17);
    ctx.quadraticCurveTo(cx, cy + 29, cx + 12, cy + 17);
    ctx.stroke();
  } else {
    const k = 0.62 + 0.5 * open;
    ctx.save();
    ctx.translate(cx, cy + 21.5);
    ctx.scale(1, k);
    ctx.translate(-cx, -(cy + 21.5));
    ctx.fillStyle = grad(ctx, `mouth-${kind}`, (c) => {
      const g = c.createLinearGradient(0, cy + 9, 0, cy + 34);
      g.addColorStop(0, kind === 'crust' ? '#5B2C10' : '#672F39');
      g.addColorStop(1, MOUTH[kind]);
      return g;
    });
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(cx, cy + 9);
    ctx.bezierCurveTo(cx + 7.8, cy + 9, cx + 12.5, cy + 14, cx + 12.5, cy + 21.5);
    ctx.bezierCurveTo(cx + 12.5, cy + 29, cx + 7, cy + 34, cx, cy + 34);
    ctx.bezierCurveTo(cx - 7, cy + 34, cx - 12.5, cy + 29, cx - 12.5, cy + 21.5);
    ctx.bezierCurveTo(cx - 12.5, cy + 14, cx - 7.8, cy + 9, cx, cy + 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/* 画一遍完整的糖壳桃桃（320 画板坐标） */
function paintCrust(ctx, { squint, mouthOpen }) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // 梗
  ctx.lineWidth = 4.6;
  ctx.strokeStyle = INK;
  ctx.fillStyle = linear(ctx, 'stem-crust', 0, 0, 320, 320, [[0, '#B67B40'], [1, '#7A431E']]);
  traceStem(ctx);
  ctx.fill();
  ctx.stroke();

  leaves(ctx, 'crust');

  // 糖壳本体
  ctx.fillStyle = radial(ctx, 'shell', 108.8, 70.4, 0, 108.8, 70.4, 288, [
    [0, '#FFF7D1'], [0.24, '#FFE594'], [0.5, '#FBC14E'], [0.74, '#E89728'], [1, '#BF6514'],
  ]);
  traceBody(ctx);
  ctx.fill();

  // 壳面细节（裁在壳内）
  ctx.save();
  traceBody(ctx);
  ctx.clip();
  ctx.strokeStyle = linear(ctx, 'rim', 0, 0, 320, 320, [[0, '#FFEFB8'], [0.4, '#DB8E26'], [1, '#7E3B0D']]);
  ctx.lineWidth = 17;
  traceBody(ctx);
  ctx.stroke();

  ctx.save();
  ctx.translate(211, 228);
  ctx.rotate((-30 * Math.PI) / 180);
  ctx.fillStyle = radial(ctx, 'shade', 0, 0, 0, 0, 0, 70, [[0, 'rgba(154,70,11,0.5)'], [0.55, 'rgba(154,70,11,0.25)'], [1, 'rgba(154,70,11,0)']]);
  ctx.scale(1, 50 / 70);
  ctx.beginPath();
  ctx.arc(0, 0, 70, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 烤色
  ctx.save();
  ctx.translate(242, 187);
  ctx.rotate((18 * Math.PI) / 180);
  ctx.fillStyle = radial(ctx, 'burn', 0, 0, 0, 0, 0, 28, [[0, 'rgba(142,63,12,0.5)'], [0.6, 'rgba(142,63,12,0.24)'], [1, 'rgba(142,63,12,0)']]);
  ctx.scale(17 / 28, 1);
  ctx.beginPath();
  ctx.arc(0, 0, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.globalAlpha *= 0.7;
  ctx.translate(100, 232);
  ctx.fillStyle = radial(ctx, 'burn2', 0, 0, 0, 0, 0, 22, [[0, 'rgba(142,63,12,0.5)'], [0.6, 'rgba(142,63,12,0.24)'], [1, 'rgba(142,63,12,0)']]);
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 小烤斑
  ctx.fillStyle = 'rgba(164,78,16,0.32)';
  for (const [x, y, rx, ry, rot] of [[235, 212, 5.2, 3.2, 24], [110, 242, 5.6, 3.2, -20], [197, 257, 4.2, 2.4, 10]]) {
    ellipse(ctx, x, y, rx, ry, (rot * Math.PI) / 180);
    ctx.fill();
  }

  // 内缘细光
  ctx.strokeStyle = 'rgba(255,247,201,0.55)';
  ctx.lineWidth = 4;
  tracePath(ctx, [['M', 60, 137], ['C', 66, 106, 82, 84, 102, 68]]);
  ctx.stroke();

  // 高光
  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  tracePath(ctx, [['M', 84, 112], ['C', 92, 92, 110, 77, 131, 69], ['C', 136, 67, 139, 71, 135, 78], ['C', 122, 92, 108, 105, 98, 122], ['C', 93, 131, 82, 125, 84, 112], ['Z']]);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  tracePath(ctx, [['M', 104, 130], ['C', 111, 120, 119, 112, 128, 104], ['C', 131, 101, 134, 104, 132, 108], ['C', 124, 122, 116, 134, 108, 146], ['C', 104, 152, 99, 138, 104, 130], ['Z']]);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  circle(ctx, 80, 128, 4);
  ctx.fill();

  // 糖壳反光丝
  ctx.strokeStyle = 'rgba(255,244,192,0.45)';
  ctx.lineWidth = 2.4;
  tracePath(ctx, [['M', 185, 105], ['C', 196, 115, 205, 127, 211, 141]]);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,244,192,0.38)';
  tracePath(ctx, [['M', 210, 139], ['C', 214, 146, 214, 153, 211, 160]]);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,244,192,0.35)';
  tracePath(ctx, [['M', 204, 126], ['C', 211, 126, 217, 128, 223, 133]]);
  ctx.stroke();

  // 壳内糖粒
  for (const [x, y, r, rot] of [[202, 104, 4, 15], [228, 173, 3.4, -20], [103, 232, 4.2, 20], [203, 251, 3.6, -10], [64, 164, 3.2, -30], [243, 158, 3.2, 25], [176, 233, 3.4, 30], [87, 174, 3.2, 18]]) {
    sugarBit(ctx, x, y, r, rot);
  }
  ctx.restore();

  // 壳轮廓
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5.5;
  traceBody(ctx);
  ctx.stroke();

  // 梗下的小裂纹
  ctx.strokeStyle = 'rgba(138,69,18,0.55)';
  ctx.lineWidth = 3.4;
  tracePath(ctx, [['M', 155, 99], ['C', 152, 109, 148, 116, 142, 122]]);
  ctx.stroke();
  tracePath(ctx, [['M', 165, 99], ['C', 168, 109, 172, 116, 178, 122]]);
  ctx.stroke();

  // 糖晶
  crystal(ctx, 233, 112, 1, -8);
  crystal(ctx, 252, 130, 0.62, 14);
  crystal(ctx, 71, 152, 0.82, -18);
  crystal(ctx, 158, 247, 0.78, 12);
  crystal(ctx, 185, 240, 0.46, -30);

  // 脸
  face(ctx, 160, 176, { squint, mouthOpen, blush: '#FF6C76', blushAlpha: 0.44, kind: 'crust' });

  // 糖霜闪光
  star(ctx, 51, 70, 8.5, '#FFE49A');
  star(ctx, 252, 59, 7, '#FFFFFF');
  star(ctx, 259, 211, 6.5, '#FFF2B8');
  star(ctx, 55, 217, 5, '#FFEFC0');
  ctx.fillStyle = '#FFE49A'; circle(ctx, 268, 96, 2.6); ctx.fill();
  ctx.fillStyle = '#FFFFFF'; circle(ctx, 48, 116, 2.2); ctx.fill();
  ctx.fillStyle = '#FFF2B8'; circle(ctx, 272, 174, 2.2); ctx.fill();

  sugarBit(ctx, 47, 185, 4.4, -18, '#FFE8A0', 0.9);
  sugarBit(ctx, 266, 229, 4.6, 22, '#FFF0B8', 0.9);
  sugarBit(ctx, 234, 269, 3.6, -20, '#FFD574', 0.9);
  sugarBit(ctx, 68, 249, 3.4, 28, '#FFE8A0', 0.85);
}

/* 画一遍软芯桃气包（碎壳之后露出来的那一只） */
function paintCore(ctx, { squint, mouthOpen }) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.lineWidth = 4.6;
  ctx.strokeStyle = INK;
  ctx.fillStyle = linear(ctx, 'stem-core', 0, 0, 320, 320, [[0, '#B28354'], [1, '#7B4E2E']]);
  traceStem(ctx);
  ctx.fill();
  ctx.stroke();

  leaves(ctx, 'core');

  ctx.fillStyle = radial(ctx, 'core-shell', 108.8, 76.8, 0, 108.8, 76.8, 281.6, [
    [0, '#FFE4C7'], [0.34, '#FFBBA9'], [0.68, '#FF8FA7'], [1, '#ED6A90'],
  ]);
  traceBody(ctx);
  ctx.fill();

  ctx.save();
  traceBody(ctx);
  ctx.clip();
  ctx.save();
  ctx.translate(212, 228);
  ctx.rotate((-30 * Math.PI) / 180);
  ctx.fillStyle = radial(ctx, 'core-shade', 0, 0, 0, 0, 0, 70, [[0, 'rgba(217,74,125,0.4)'], [0.55, 'rgba(217,74,125,0.2)'], [1, 'rgba(217,74,125,0)']]);
  ctx.scale(1, 50 / 70);
  ctx.beginPath();
  ctx.arc(0, 0, 70, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = 'rgba(255,255,255,0.58)';
  ellipse(ctx, 99, 103, 32, 14, (-28 * Math.PI) / 180);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.62)';
  circle(ctx, 76, 124, 5.5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.24)';
  ctx.lineWidth = 6;
  tracePath(ctx, [['M', 238, 202], ['C', 246, 216, 244, 232, 236, 245]]);
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = INK;
  ctx.lineWidth = 5.5;
  traceBody(ctx);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(149,62,88,0.5)';
  ctx.lineWidth = 3.4;
  tracePath(ctx, [['M', 155, 99], ['C', 152, 109, 148, 116, 142, 122]]);
  ctx.stroke();
  tracePath(ctx, [['M', 165, 99], ['C', 168, 109, 172, 116, 178, 122]]);
  ctx.stroke();

  face(ctx, 160, 176, { squint, mouthOpen, blush: '#FF6F94', blushAlpha: 0.44, kind: 'core' });

  star(ctx, 51, 70, 8.5, '#FFD36E');
  star(ctx, 252, 59, 7, '#FFFFFF');
  ctx.fillStyle = '#FFD36E'; circle(ctx, 268, 96, 2.6); ctx.fill();
  ctx.fillStyle = '#FFFFFF'; circle(ctx, 48, 116, 2.2); ctx.fill();
}

/* ---------------- 裂纹（从按压点长出来的分叉折线） ---------------- */

function seededRandom(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 生成一级裂纹的折线（320 画板坐标，相对按压点）。
 * 沿用原型参数：一级 5 臂 / 34 长，二级 7 臂 / 52，三级 9 臂 / 70，二级起每两臂一分叉。
 * 返回 [[ [x,y], ... ], ...]（每条是一条折线，后续可合成为单条 stroke 路径）。
 */
function buildCracks(level, originX, originY) {
  const lv = Math.max(1, Math.min(3, Math.floor(Number(level) || 1)));
  const rand = seededRandom(lv * 7919 + Math.round(originX) * 31 + Math.round(originY) * 17);
  const arms = lv === 1 ? 5 : lv === 2 ? 7 : 9;
  const baseLen = [34, 52, 70][lv - 1];
  const lines = [];
  const ox = Math.max(86, Math.min(234, originX));
  const oy = Math.max(86, Math.min(234, originY));

  for (let i = 0; i < arms; i++) {
    const angle = (Math.PI * 2 * i) / arms + (rand() - 0.5) * 0.6;
    const len = baseLen * (0.72 + rand() * 0.56);
    const pts = [[ox, oy]];
    let a = angle;
    let x = 0;
    let y = 0;
    const segs = 3 + Math.floor(rand() * 2);
    for (let s = 0; s < segs; s++) {
      a += (rand() - 0.5) * 1.05;
      const step = (len / segs) * (0.72 + rand() * 0.58);
      x += Math.cos(a) * step;
      y += Math.sin(a) * step;
      pts.push([ox + x, oy + y]);
    }
    lines.push({ pts, w: 1 });

    if (lv >= 2 && i % 2 === 0) {
      const from = pts[1 + Math.floor(rand() * (pts.length - 1))];
      const branchAngle = angle + (rand() < 0.5 ? 1 : -1) * (0.8 + rand() * 0.5);
      const branchLen = len * (0.24 + rand() * 0.28);
      const mid = [from[0] + Math.cos(branchAngle) * branchLen * 0.55 + (rand() - 0.5) * 5, from[1] + Math.sin(branchAngle) * branchLen * 0.55 + (rand() - 0.5) * 5];
      lines.push({ pts: [from, mid, [from[0] + Math.cos(branchAngle) * branchLen, from[1] + Math.sin(branchAngle) * branchLen]], w: 0.6 });
    }
  }
  return lines;
}

/** 把多条折线按进度 progress(0..1) 画出来：深色阴影 + 浅色高光两遍，粗细随分叉递减。 */
function drawCracks(ctx, lines, progress = 1) {
  if (!lines || !lines.length) return;
  const p = Math.max(0, Math.min(1, progress));
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const paints = [
    { color: '#5C3518', width: 4.2, alpha: 0.95, dy: 1.5 },
    { color: '#FFF3C9', width: 2.0, alpha: 0.9, dy: -0.7 },
  ];
  for (const paint of paints) {
    ctx.strokeStyle = paint.color;
    ctx.globalAlpha = paint.alpha;
    ctx.save();
    ctx.translate(0, paint.dy);
    for (const line of lines) {
      const pts = Array.isArray(line) ? line : line.pts;
      const w = Array.isArray(line) ? 1 : (line.w || 1);
      if (!pts || pts.length < 2) continue;
      ctx.lineWidth = paint.width * w;
      let total = 0;
      for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      let remain = total * p;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length && remain > 0.01; i++) {
        const segLen = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        const k = Math.min(1, remain / (segLen || 1));
        ctx.lineTo(pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k);
        remain -= segLen;
      }
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

/**
 * 主入口：把整只桃桃画在 (0,0)（已由调用方平移/旋转/缩放）。
 * art = { r, press, broken, time, crustAlpha, coreAlpha, cracks:[{lines, progress}], reduced }
 */
function drawPeach(ctx, art) {
  const r = Math.max(8, Number(art.r) || 100);
  const s = r / 160;
  const press = Math.max(0, Math.min(1.25, Number(art.press) || 0));
  const squint = Math.min(1, press * 1.25);
  const mouthOpen = Math.max(0, Math.min(1, (press - 0.1) * 1.5));

  ctx.save();
  ctx.scale(s, s);
  ctx.translate(-160, -160);

  const crustAlpha = art.crustAlpha === undefined ? 1 : Math.max(0, Math.min(1, art.crustAlpha));
  const coreAlpha = art.coreAlpha === undefined ? 0 : Math.max(0, Math.min(1, art.coreAlpha));

  if (coreAlpha > 0.01) {
    ctx.save();
    ctx.globalAlpha = coreAlpha;
    paintCore(ctx, { squint, mouthOpen });
    ctx.restore();
  }
  if (crustAlpha > 0.01) {
    ctx.save();
    ctx.globalAlpha = crustAlpha;
    paintCrust(ctx, { squint, mouthOpen });
    // 裂纹裁在壳内，从按压点爬开、保留不消失
    if (art.cracks && art.cracks.length) {
      ctx.save();
      traceBody(ctx);
      ctx.clip();
      for (const crack of art.cracks) drawCracks(ctx, crack.lines, crack.progress);
      ctx.restore();
    }
    ctx.restore();
  }
  ctx.restore();
}

module.exports = {
  drawPeach,
  paintCrust,
  paintCore,
  paintFace: face,
  buildCracks,
  drawCracks,
  traceBody,
  BODY,
};
