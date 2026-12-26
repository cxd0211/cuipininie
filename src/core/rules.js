/**
 * 脆皮捏捏 · 纯规则：按压累积糖壳压力、三级裂纹阈值、碎裂判定。
 * 不碰画布、不读时间，Node 单测与真机跑的是同一份代码。
 * 数值沿用 H5 原型，手感不变：连点 5 下碎，按住约 1.29 秒碎（双指约 0.9 秒）。
 */

const CRISP_BREAK_AT = 100;
const CRISP_TAP = 20;
const CRISP_HOLD_RATE = 62; // 每秒
const CRISP_TWO_FINGER = 1.8;
const CRISP_LEVELS = [25, 50, 75];
const CRISP_MAX_LEVEL = CRISP_LEVELS.length;

function crispLevelFor(pressure) {
  const p = Math.max(0, Number(pressure) || 0);
  let level = 0;
  for (const threshold of CRISP_LEVELS) {
    if (p >= threshold) level += 1;
  }
  return Math.min(level, CRISP_MAX_LEVEL);
}

function createCrispState() {
  return { pressure: 0, level: 0, broken: false };
}

function resetCrispState(state) {
  state.pressure = 0;
  state.level = 0;
  state.broken = false;
  return state;
}

/** 给糖壳增加 amount 压力（0–100 封顶）。返回本帧新跨过的裂纹等级与是否刚好碎裂。 */
function addCrispPressure(state, amount) {
  const before = { pressure: state.pressure, level: state.level, broken: state.broken };
  if (state.broken) {
    return { before, pressure: state.pressure, level: state.level, newLevels: [], justBroke: false };
  }
  const delta = Math.max(0, Number(amount) || 0);
  state.pressure = Math.min(CRISP_BREAK_AT, state.pressure + delta);
  const level = crispLevelFor(state.pressure);
  const newLevels = [];
  for (let next = before.level + 1; next <= level; next++) newLevels.push(next);
  state.level = level;
  const justBroke = state.pressure >= CRISP_BREAK_AT;
  if (justBroke) state.broken = true;
  return {
    before,
    pressure: state.pressure,
    level: state.level,
    newLevels,
    justBroke: justBroke && !before.broken,
  };
}

/**
 * 这一帧按住应该增加多少压力。dt 上限 0.25 秒：既能吞掉切后台带来的巨大时间差，
 * 又能让 4fps 以上的任何设备都按真实经过时间加压——低帧率下糖壳也敲得碎。
 */
function crispFramePressure(dt, pointers = 1) {
  const seconds = Math.min(Math.max(Number(dt) || 0, 0), 0.25);
  const multiplier = pointers >= 2 ? CRISP_TWO_FINGER : 1;
  return CRISP_HOLD_RATE * seconds * multiplier;
}

/** 一次按下（tap）立即增加的压力。 */
function crispTap() {
  return CRISP_TAP;
}

module.exports = {
  CRISP_BREAK_AT,
  CRISP_TAP,
  CRISP_HOLD_RATE,
  CRISP_TWO_FINGER,
  CRISP_LEVELS,
  CRISP_MAX_LEVEL,
  crispLevelFor,
  createCrispState,
  resetCrispState,
  addCrispPressure,
  crispFramePressure,
  crispTap,
};
