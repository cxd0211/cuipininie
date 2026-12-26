/**
 * 平台探测：有 tt.createCanvas 就是抖音小游戏（含抖音开发者工具），否则当浏览器预览。
 * 游戏其余代码只 require 这个文件拿 platform，不直接碰 tt / window。
 * 注意：小游戏里全局对象是 GameGlobal，浏览器是 window；用 typeof 保护，避免直接引用未定义变量。
 */

const { createDouyinPlatform } = require('./douyin.js');
const { createWebPlatform } = require('./web.js');

function getTt() {
  if (typeof tt !== 'undefined' && tt) return tt; // eslint-disable-line no-undef
  if (typeof globalThis !== 'undefined' && globalThis.tt) return globalThis.tt;
  return null;
}

function detect() {
  const t = getTt();
  if (t && typeof t.createCanvas === 'function') return 'douyin';
  return 'web';
}

function createPlatform(options = {}) {
  const kind = options.platform || detect();
  if (kind === 'douyin') return createDouyinPlatform(getTt(), options);
  return createWebPlatform(options);
}

module.exports = { createPlatform, detect, getTt };
