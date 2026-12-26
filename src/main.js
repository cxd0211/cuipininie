/**
 * 启动：装配平台适配层 + 游戏。抖音里由 game.js 调用；浏览器预览里由 preview/bundle.js 调用。
 */

const { createPlatform } = require('./platform/index.js');
const { createGame } = require('./game.js');
const config = require('./config.js');

function boot(options = {}) {
  const platform = options.platformObject || createPlatform(options);
  const game = createGame({ platform, config });
  game.start();
  // 浏览器预览/自动化验收：把调试口挂到 window，真机不挂。
  if (platform.name === 'web') {
    globalThis.__CRISPY_DEBUG__ = { game, platform, config };
  }
  return { platform, game };
}

module.exports = { boot };
