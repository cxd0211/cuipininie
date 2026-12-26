/**
 * 脆皮捏捏 · 本地档案（纯逻辑，不碰平台存储）。
 * 只记：今日脆响、累计脆响、音效开关、震动开关、上次日期。
 * 跨日用本机日历的 YYYY-MM-DD；过了零点只清「今日」，累计与偏好留下。
 */

const STORAGE_KEY = 'cuipininie.profile.v1';
const PROFILE_VERSION = 1;
const DAILY_GOAL = 10; // 今日脆响满格：10 只。满格后继续敲，不设上限、不惩罚。

function dateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function countOf(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.floor(n);
}

function isDateKey(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function defaultProfile(today = dateKey()) {
  return {
    version: PROFILE_VERSION,
    daily: { date: today, count: 0 },
    total: 0,
    sound: true,
    haptic: true,
    firstSeen: today,
  };
}

/** 把任何来源（旧值、手改、损坏）的数据收拾成可用档案；坏数据一律回落到默认值。 */
function normalizeProfile(raw, today = dateKey()) {
  const fallback = defaultProfile(today);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fallback;

  const profile = defaultProfile(today);
  profile.sound = typeof raw.sound === 'boolean' ? raw.sound : true;
  profile.haptic = typeof raw.haptic === 'boolean' ? raw.haptic : true;
  profile.firstSeen = isDateKey(raw.firstSeen) ? raw.firstSeen : today;
  profile.total = countOf(raw.total);

  const daily = raw.daily;
  if (daily && typeof daily === 'object' && isDateKey(daily.date)) {
    profile.daily.date = today;
    profile.daily.count = daily.date === today ? countOf(daily.count) : 0;
  }
  // 今日不可能多于累计（被改坏的自洽修复）。
  profile.total = Math.max(profile.total, profile.daily.count);
  profile.daily.count = Math.min(profile.daily.count, profile.total);
  return profile;
}

/** 跨日：今日清零，累计与偏好保留。就地修改并返回 profile。 */
function ensureToday(profile, today = dateKey()) {
  if (!profile.daily || profile.daily.date !== today) {
    profile.daily = { date: today, count: 0 };
  }
  return profile;
}

/** 捏碎一只：今日 +1、累计 +1。返回是否刚好跨过今日目标（只触发一次）。 */
function addBreak(profile, { today = dateKey(), amount = 1 } = {}) {
  ensureToday(profile, today);
  const n = countOf(amount);
  const delta = Math.max(1, n);
  const before = profile.daily.count;
  profile.daily.count = before + delta;
  profile.total = countOf(profile.total) + delta;
  const justFilled = before < DAILY_GOAL && profile.daily.count >= DAILY_GOAL;
  return { delta, count: profile.daily.count, total: profile.total, justFilled };
}

function goalState(count, goal = DAILY_GOAL) {
  const safe = Math.max(0, Math.floor(Number(count) || 0));
  return {
    count: safe,
    percent: Math.min(100, Math.round((safe / goal) * 100)),
    remaining: Math.max(0, goal - safe),
    full: safe >= goal,
  };
}

/** 日期角标：12.26 */
function formatDateChip(today) {
  const parts = String(today).split('-');
  if (parts.length !== 3) return '';
  return `${Number(parts[1])}.${parts[2]}`;
}

/** 分享文案：0 只也如实说，不编成绩、不带个人资料。 */
function buildShareText(profile, { gameName = '脆皮捏捏', url = '' } = {}) {
  const broken = countOf(profile?.daily?.count);
  const tail = url ? ` → ${url}` : '';
  if (broken > 0) {
    return `今天我在「${gameName}」捏碎了 ${broken} 只糖壳桃桃，咔嚓一声超解压！来听个响${tail}`;
  }
  return `我在「${gameName}」敲糖壳：按住糖壳桃桃，咔嚓碎开再揉软芯，来试一下${tail}`;
}

module.exports = {
  STORAGE_KEY,
  PROFILE_VERSION,
  DAILY_GOAL,
  dateKey,
  defaultProfile,
  normalizeProfile,
  ensureToday,
  addBreak,
  goalState,
  formatDateChip,
  buildShareText,
  countOf,
};
