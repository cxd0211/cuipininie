/**
 * 生成「单文件试玩页」：preview/standalone.html —— 把 bundle.js 内联进 HTML，
 * 双击就能在浏览器里玩（不需要本地服务器），也方便发到手机上用。
 * 用法：node tools/bundle.mjs && node tools/standalone.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(root, 'preview/index.html'), 'utf8');
const bundle = readFileSync(join(root, 'preview/bundle.js'), 'utf8');
const out = html
  .replace('<title>脆皮捏捏 · 浏览器预览</title>', '<title>脆皮捏捏 · 试玩</title>')
  .replace('<script src="./bundle.js"></script>', `<script>\n${bundle}\n</script>`);
writeFileSync(join(root, 'preview/standalone.html'), out);
console.log(`已生成 preview/standalone.html（${(Buffer.byteLength(out) / 1024).toFixed(1)} KB，单文件）`);
