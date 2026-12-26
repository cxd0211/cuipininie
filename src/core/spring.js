/**
 * 捏捏的弹簧物理与形变（欠阻尼，松手会过冲、抖两下再停）。不碰画布，方便在 Node 里验证。
 * 数值沿用 H5 原型：按下去扁，松手回弹，约 0.7 秒安静下来。
 */

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function createSquishState() {
  return { amount: 0, velocity: 0 };
}

/**
 * 一帧弹簧积分。
 * target: 0 = 松开；0~0.8 = 普通按住；1 左右 = 深捏 / 多指。
 * reduced: 低端机 / 减少动效时抬高阻尼，不做大幅过冲。
 */
function stepSquish(state, dt, target, { reduced = false } = {}) {
  const h = clamp(Number(dt) || 0, 0, 0.04);
  if (h === 0) return state;
  const safeTarget = clamp(Number(target) || 0, 0, 1.2);
  const stiffness = reduced ? 150 : target > state.amount ? 220 : 200;
  const damping = reduced ? 26 : 11.5;

  const accel = (safeTarget - state.amount) * stiffness - state.velocity * damping;
  state.velocity += accel * h;
  state.amount += state.velocity * h;

  // 软垫边界：压到 0 不能倒着走，给一点弹性反跳；最深也有上限。
  if (state.amount < 0) {
    state.amount = 0;
    state.velocity = Math.abs(state.velocity) * (reduced ? 0 : 0.28);
  }
  if (state.amount > 1.25) {
    state.amount = 1.25;
    state.velocity = -Math.abs(state.velocity) * 0.2;
  }
  if (!Number.isFinite(state.amount) || !Number.isFinite(state.velocity)) {
    state.amount = 0;
    state.velocity = 0;
  }
  if (Math.abs(state.velocity) < 0.0015 && Math.abs(safeTarget - state.amount) < 0.002) {
    state.amount = safeTarget;
    state.velocity = 0;
  }
  return state;
}

/** 弹簧是否已经回家（可以停帧）。 */
function isSquishSettled(state, target = 0) {
  return Math.abs(state.amount - target) < 0.002 && Math.abs(state.velocity) < 0.003;
}

/** 由压缩量 amount 与拖动偏移（约 -1..1）算形变参数。 */
function squishPose(amount, dragX = 0, dragY = 0, reduced = false) {
  const a = clamp(Number(amount) || 0, 0, 1.25);
  const side = clamp(Number(dragX) || 0, -1, 1);
  const lift = clamp(Number(dragY) || 0, -1, 1);
  if (reduced) {
    return {
      x: 0,
      y: 0,
      rotate: 0,
      scaleX: 1 + 0.16 * Math.min(a, 1),
      scaleY: 1 - 0.18 * Math.min(a, 1) + Math.max(0, a - 1) * 0.2,
    };
  }
  return {
    x: side * 26,
    y: a * 4 + lift * 18,
    rotate: side * 7,
    scaleX: 1 + 0.27 * a + Math.abs(side) * 0.07,
    scaleY: 1 - 0.29 * Math.min(a, 1) + Math.max(0, a - 1) * 0.3,
  };
}

/** 把手指位移（逻辑 px）换成 -1..1 的拖动偏移：拖得远歪得多，但有上限。 */
function dragToOffset(dx, dy, unit = 180) {
  const u = Math.max(120, Number(unit) || 180);
  return {
    x: clamp(dx / u, -1, 1),
    y: clamp(dy / u, -1, 1),
  };
}

module.exports = {
  clamp,
  createSquishState,
  stepSquish,
  isSquishSettled,
  squishPose,
  dragToOffset,
};
