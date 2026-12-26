/**
 * 极简 CommonJS 打包器：只为了在浏览器预览里跑与抖音完全相同的源码。
 * 不做转译、不做压缩：把 require('./x.js') 解析成模块表，按需执行。
 * 用法：node tools/bundle.mjs   →  preview/bundle.js
 */
import { readFileSync, writeFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { dirname, join, posix, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const entry = 'game.js';
const modules = new Map();

function normalize(id) {
  return id.split('\\').join('/');
}

function resolveId(fromId, request) {
  if (!request.startsWith('.')) throw new Error(`只支持相对路径 require：${fromId} → ${request}`);
  const base = posix.dirname(fromId);
  let target = posix.normalize(posix.join(base, request));
  if (existsSync(join(root, target)) && statSync(join(root, target)).isDirectory()) target += '/index.js';
  if (!target.endsWith('.js')) target += '.js';
  if (!existsSync(join(root, target))) throw new Error(`找不到模块：${fromId} → ${request}`);
  return target;
}

function visit(id) {
  if (modules.has(id)) return;
  const code = readFileSync(join(root, id), 'utf8');
  const deps = {};
  const re = /require\(\s*['"]([^'"]+)['"]\s*\)/g;
  let m;
  while ((m = re.exec(code))) {
    const req = m[1];
    const target = resolveId(id, req);
    deps[req] = target;
    visit(target);
  }
  modules.set(id, { code, deps });
}

visit(entry);

const parts = [];
parts.push('/* 脆皮捏捏 · 浏览器预览打包（由 tools/bundle.mjs 生成，请勿手改） */');
parts.push('(function () {');
parts.push('  var __modules = {};');
parts.push('  var __cache = {};');
parts.push('  function __req(id) {');
parts.push('    if (__cache[id]) return __cache[id].exports;');
parts.push('    var module = { exports: {} };');
parts.push('    __cache[id] = module;');
parts.push('    __modules[id](module, module.exports, __requireFor(id));');
parts.push('    return module.exports;');
parts.push('  }');
parts.push('  var __maps = {};');
parts.push('  function __requireFor(id) {');
parts.push('    return function (p) {');
parts.push('      var target = __maps[id] && __maps[id][p];');
parts.push('      if (!target) throw new Error("require 未解析: " + p + " @ " + id);');
parts.push('      return __req(target);');
parts.push('    };');
parts.push('  }');
for (const [id, mod] of modules) {
  parts.push(`  __maps[${JSON.stringify(id)}] = ${JSON.stringify(mod.deps)};`);
  parts.push(`  __modules[${JSON.stringify(id)}] = function (module, exports, require) {`);
  parts.push(mod.code);
  parts.push('  };');
}
parts.push(`  __req(${JSON.stringify(entry)});`);
parts.push('})();');

mkdirSync(join(root, 'preview'), { recursive: true });
const out = parts.join('\n');
writeFileSync(join(root, 'preview/bundle.js'), out);
const kb = (Buffer.byteLength(out) / 1024).toFixed(1);
console.log(`打包完成：${modules.size} 个模块 → preview/bundle.js（${kb} KB）`);
console.log([...modules.keys()].join('\n'));
