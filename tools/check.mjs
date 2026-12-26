/**
 * 静态检查：不跑游戏，只盯「移植到抖音小游戏时最容易踩的坑」。
 *  - 三个必要文件与 JSON 合法性；
 *  - 平台隔离：除 src/platform/*.js 外不许出现 tt / document / window / localStorage / navigator；
 *  - 源码里不许出现外部 URL（零第三方请求、零外链）；
 *  - 包内文件类型必须在小游戏允许列表里；主包体积 < 4MB；
 *  - 合规文案（健康游戏忠告）与配置齐全。
 * 用法：node tools/check.mjs
 */
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const problems = [];
const notes = [];
const fail = (msg) => problems.push(msg);
const pass = (msg) => notes.push(msg);

// 1. 必要文件
for (const f of ['game.js', 'game.json', 'project.config.json']) {
  if (!existsSync(join(root, f))) fail(`缺少必要文件 ${f}`);
}
for (const f of ['game.json', 'project.config.json', 'package.json']) {
  try { JSON.parse(readFileSync(join(root, f), 'utf8')); pass(`${f} 是合法 JSON`); }
  catch (err) { fail(`${f} 不是合法 JSON：${err.message}`); }
}
const game = JSON.parse(readFileSync(join(root, 'game.json'), 'utf8'));
if (game.deviceOrientation !== 'portrait') fail('game.json 应设 deviceOrientation: portrait（竖屏）');
else pass('game.json：竖屏 portrait');

// 2. 平台隔离
function walk(dir, list = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, list);
    else list.push(full);
  }
  return list;
}
const srcFiles = walk(join(root, 'src')).filter((f) => f.endsWith('.js'));
for (const file of srcFiles) {
  const rel = relative(root, file).split('\\').join('/');
  const code = readFileSync(file, 'utf8');
  const bare = code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/([^:])\/\/.*$/gm, '$1');
  const isPlatform = rel.startsWith('src/platform/');
  if (!isPlatform && /(^|[^.\w])tt\.[a-zA-Z]/.test(bare)) fail(`${rel} 直接用了 tt API（应只在 src/platform/ 里）`);
  if (rel !== 'src/platform/web.js' && /\b(document|window|localStorage|navigator)\b/.test(bare)) {
    fail(`${rel} 用了浏览器全局对象（应只在 src/platform/web.js）`);
  }
  if (/https?:\/\//.test(bare)) fail(`${rel} 源码里有外部 URL`);
  const chk = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (chk.status !== 0) fail(`${rel} 语法错误：${chk.stderr.split('\n')[0]}`);
}
const entry = readFileSync(join(root, 'game.js'), 'utf8');
if (!/require\('\.\/src\/main\.js'\)/.test(entry)) fail('game.js 应 require ./src/main.js');
pass(`平台隔离：${srcFiles.length} 个源文件检查通过`);

// 3. 包内文件类型与体积（会被上传的部分：game.js / game.json / project.config.json / src）
const ALLOWED = new Set(['.js', '.json', '.png', '.jpg', '.jpeg', '.svg', '.mp3', '.wav', '.ogg', '.m4a', '.ttf', '.woff', '.wasm', '.txt']);
const runtime = [join(root, 'game.js'), join(root, 'game.json'), join(root, 'project.config.json'), ...srcFiles];
let bytes = 0;
for (const f of runtime) {
  bytes += statSync(f).size;
  if (!ALLOWED.has(extname(f).toLowerCase())) fail(`包内文件类型不被允许：${relative(root, f)}`);
}
const mb = bytes / 1024 / 1024;
if (mb > 4) fail(`主包 ${mb.toFixed(2)}MB 超过 4MB`);
else pass(`包体：${runtime.length} 个文件、${(bytes / 1024).toFixed(1)}KB（主包上限 4MB，总包 20MB）`);

// 4. 合规文案与配置
const panels = readFileSync(join(root, 'src/render/panels.js'), 'utf8');
if (!panels.includes('抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。')) {
  fail('启动页缺少《健康游戏忠告》全文');
} else pass('启动页含《健康游戏忠告》全文');
if (!panels.includes('健康游戏忠告')) fail('缺少「健康游戏忠告」标题');
const config = readFileSync(join(root, 'src/config.js'), 'utf8');
if (!/gameName:\s*'脆皮捏捏'/.test(config)) fail('config.gameName 应为「脆皮捏捏」（须与软著登记名一致）');
else pass('游戏名：脆皮捏捏');
if (/copyrightNo:\s*''/.test(config)) notes.push('提示：src/config.js 的 copyrightNo 还是空的，提审前填软著登记号（启动页会显示）');
else pass('软著登记号已配置');

// 5. 文案禁忌：源码里不出现现金符号 / 英文贴纸
const allCode = srcFiles.map((f) => readFileSync(f, 'utf8')).join('\n');
if (/[￥¥]|CNY|RMB/.test(allCode)) fail('源码里出现现金符号（自审 P0 禁止）');
else pass('无现金符号');

console.log(`\n脆皮捏捏 · 静态检查`);
for (const n of notes) console.log(`  ✓ ${n}`);
if (problems.length) {
  console.log('\n发现的问题：');
  for (const p of problems) console.log(`  ✗ ${p}`);
  process.exit(1);
}
console.log('\n全部通过');
