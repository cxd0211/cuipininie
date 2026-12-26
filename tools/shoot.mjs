/**
 * 截图小工具：用本机 Chrome（无头，CDP 驱动）打开浏览器预览并截一张图。
 * 用法：
 *   node tools/shoot.mjs --out docs/screenshots/x.png --w 390 --h 844 --dpr 2 \
 *        --url "http://127.0.0.1:4173/preview/" --eval "__CRISPY_DEBUG__.game.beginForTest()"
 * 不依赖 Playwright / Puppeteer。
 */
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from './serve.mjs';

const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((s) => {
  const [k, ...v] = s.trim().split(' ');
  return [k, v.join(' ')];
}));
const width = Number(args.w || 390);
const height = Number(args.h || 844);
const dpr = Number(args.dpr || 2);
const out = resolve(args.out || 'docs/screenshots/preview.png');
const wait = Number(args.wait || 700);
const chrome = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let server = null;
let url = args.url || '';
if (!url || args.serve) {
  server = await startServer(0);
  url = `http://127.0.0.1:${server.address().port}/preview/`;
}

const profile = await mkdtemp(join(tmpdir(), 'crispy-shoot-'));
const port = 9500 + Math.floor(Math.random() * 300);
const proc = spawn(chrome, [
  '--headless=new', '--no-first-run', '--disable-gpu', '--hide-scrollbars', '--mute-audio',
  '--force-color-profile=srgb', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank',
], { stdio: 'ignore' });

let targets = [];
for (let i = 0; i < 80; i++) {
  try {
    targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    if (targets.some((t) => t.type === 'page')) break;
  } catch { /* 还没起来 */ }
  await sleep(150);
}
const page = targets.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((done, fail) => { ws.addEventListener('open', done, { once: true }); ws.addEventListener('error', fail, { once: true }); });
let id = 0;
const pending = new Map();
const errors = [];
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    const p = pending.get(m.id); pending.delete(m.id);
    m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result);
    return;
  }
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
});
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { resolve: res, reject: rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile: true });
await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
await send('Page.navigate', { url });
for (let i = 0; i < 60; i++) {
  await sleep(100);
  const ok = await evaluate('!!(window.__CRISPY_DEBUG__ && window.__CRISPY_DEBUG__.game)').catch(() => false);
  if (ok) break;
}
await sleep(wait);
if (args.eval) {
  await evaluate(args.eval);
  await sleep(Number(args.after || 500));
}
if (args.dataurl) {
  const data = await evaluate(args.dataurl);
  if (typeof data === 'string' && data.startsWith('data:image/png;base64,')) {
    const file = resolve(args.out2 || out.replace(/\.png$/, '-full.png'));
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, Buffer.from(data.split(',')[1], 'base64'));
    console.log(`导出 dataURL → ${file}`);
  } else {
    console.log('dataurl 表达式没有返回 PNG dataURL');
  }
}
const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
await mkdir(dirname(out), { recursive: true });
await writeFile(out, Buffer.from(shot.data, 'base64'));
console.log(`截图已保存：${out} (${width}×${height} @${dpr}x)`);
if (errors.length) console.log('页面错误：\n' + errors.join('\n'));
else console.log('页面无脚本错误');
ws.close();
proc.kill('SIGKILL');
if (server) server.close();
process.exit(0);
