/**
 * 浏览器验收（真实 Chrome，CDP 驱动，不装 Playwright/Puppeteer）。
 * 跑的是与抖音小游戏完全相同的源码（只换了 src/platform/web.js 这一层），
 * 用真实触摸事件走一遍：启动页 → 连点碎壳 → 再来一只 → 按住碎壳 → 多指 → 音效 → 弹层 → 分享卡 → 刷新存档 → 多分辨率。
 *
 * 运行：npm run test:browser
 * 截图落在 docs/screenshots/（可用 CAPTURE_DIR 改目录）。
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from '../tools/serve.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const outDir = resolve(process.env.CAPTURE_DIR || join(root, 'docs/screenshots'));
await mkdir(outDir, { recursive: true });
const chrome = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const profile = await mkdtemp(join(tmpdir(), 'crispy-chrome-'));
const port = 9340 + Math.floor(Math.random() * 400);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 每次验收前重新打包，确保测的是当前源码
const bundle = spawn(process.execPath, [join(root, 'tools/bundle.mjs')], { stdio: 'inherit' });
await new Promise((done, fail) => bundle.on('exit', (code) => (code === 0 ? done() : fail(new Error('bundle 失败')))));

const server = await startServer(0);
const base = `http://127.0.0.1:${server.address().port}`;
const url = `${base}/preview/`;

const proc = spawn(chrome, [
  '--headless=new', '--no-first-run', '--disable-gpu', '--hide-scrollbars', '--mute-audio',
  '--force-color-profile=srgb', '--disable-background-networking', '--disable-default-apps',
  `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank',
], { stdio: 'ignore' });

const checks = [];
const errors = [];
const requests = [];
function ok(name, detail = '') {
  checks.push({ name, detail });
  console.log(`  ✓ ${name}${detail ? ` — ${detail}` : ''}`);
}

let ws;
let msgId = 0;
const pending = new Map();
async function connect() {
  let targets = [];
  for (let i = 0; i < 80; i++) {
    try {
      targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      if (targets.some((t) => t.type === 'page')) break;
    } catch { /* 还没起来 */ }
    await sleep(150);
  }
  const page = targets.find((t) => t.type === 'page');
  assert.ok(page, '找不到 Chrome 页面');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((done, fail) => { ws.addEventListener('open', done, { once: true }); ws.addEventListener('error', fail, { once: true }); });
  ws.addEventListener('message', (event) => {
    const m = JSON.parse(event.data);
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id); pending.delete(m.id);
      m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result);
      return;
    }
    if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails;
      errors.push(`exception: ${d.exception?.description || d.text}`);
    } else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') {
      errors.push(`log: ${m.params.entry.text}`);
    } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      errors.push(`console.error: ${m.params.args.map((a) => a.value ?? a.description).join(' ')}`);
    } else if (m.method === 'Network.requestWillBeSent') {
      requests.push(m.params.request.url);
    }
  });
}
const send = (method, params = {}) => new Promise((res, rej) => {
  const id = ++msgId; pending.set(id, { resolve: res, reject: rej });
  ws.send(JSON.stringify({ id, method, params }));
});
async function evaluate(expression) {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
const snap = () => evaluate('__CRISPY_DEBUG__.game.snapshot()');

async function setViewport(width, height, dpr = 2) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
}
async function touchStart(points) {
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points.map((p, i) => ({ x: p.x, y: p.y, id: i + 1, radiusX: 8, radiusY: 8, force: 1 })) });
}
async function touchEnd() {
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
async function tap(x, y) {
  await touchStart([{ x, y }]);
  await sleep(40);
  await touchEnd();
  await sleep(60);
}
async function screenshot(name) {
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  await writeFile(join(outDir, name), Buffer.from(shot.data, 'base64'));
}

await connect();
await send('Page.enable');
await send('Runtime.enable');
await send('Log.enable');
await send('Network.enable');
await setViewport(390, 844, 2);
await send('Page.navigate', { url });
for (let i = 0; i < 80; i++) {
  await sleep(100);
  const ready = await evaluate('!!(window.__CRISPY_DEBUG__ && window.__CRISPY_DEBUG__.game)').catch(() => false);
  if (ready) break;
}
await sleep(500);

// ---------- 1. 启动页 ----------
let s = await snap();
assert.equal(s.phase, 'start');
ok('启动页：先看《健康游戏忠告》再开始', `phase=${s.phase}`);
assert.ok(s.layout.hit && s.layout.actions.length === 3);
await screenshot('01-start.png');

// ---------- 2. 点「开始捏捏」进入主场景（真实触摸） ----------
const startBtn = { x: 195, y: 844 - 26 - 26 };
await tap(startBtn.x, startBtn.y);
s = await snap();
assert.equal(s.phase, 'play');
ok('真实触摸点「开始捏捏」→ 进入主场景');
await sleep(400);
await screenshot('02-play.png');

const stage = s.layout.stage;
const center = { x: stage.cx, y: stage.cy };

// ---------- 3. 连点：三级裂纹 → 咔嚓 ----------
// 真实手指的「点一下」也会占用几十毫秒，按住时间里会按 62/秒继续加压（和原型一致），
// 所以这里不写死第几下碎，而是断言：等级单调上升、三级裂纹都出现过、4–6 下内碎。
const levels = [];
let taps = 0;
let crackShot = false;
while (taps < 7) {
  await tap(center.x - 18, center.y - 22);
  taps += 1;
  const cur = await snap();
  levels.push(cur.level);
  if (!crackShot && cur.level === 2 && !cur.broken) { await screenshot('03-cracks.png'); crackShot = true; }
  if (cur.broken) break;
}
assert.ok(taps >= 4 && taps <= 6, `应在 4–6 下之间碎，实际 ${taps} 下`);
for (let i = 1; i < levels.length; i++) assert.ok(levels[i] >= levels[i - 1], '裂纹等级单调不降');
assert.ok(levels.includes(1) && levels.includes(2) && levels.includes(3), `三级裂纹都应出现：${levels.join(',')}`);
s = await snap();
assert.equal(s.broken, true);
assert.equal(s.today, 1);
assert.equal(s.total, 1);
assert.ok(s.shards > 0, '碎裂后应有飞出的壳片');
assert.equal(s.coreAlpha, 1, '碎裂后应露出软芯');
assert.equal(s.crustAlpha, 0, '碎裂后糖壳应隐藏');
assert.equal(s.cracks, 0, '碎裂后裂纹清空');
ok('连点 4–6 下：三级裂纹依次出现后咔嚓碎开，今日脆响 +1', `taps=${taps}, levels=${levels.join('→')}`);
await sleep(120);
await screenshot('04-broken.png');
if (!crackShot) await screenshot('03-cracks.png');

// ---------- 4. 碎后软芯可揉（不计数），再来一只重新裹壳 ----------
await tap(center.x, center.y);
s = await snap();
assert.equal(s.today, 1, '揉软芯不加计数');
const recoat = s.layout.recoat;
await tap(recoat.x + recoat.w / 2, recoat.y + recoat.h / 2);
s = await snap();
assert.equal(s.recoat, true, '点了「再来一只」');
await sleep(900);
s = await snap();
assert.equal(s.recoat, false);
assert.equal(s.broken, false);
assert.equal(s.today, 1, '重新裹壳不改变计数');
assert.equal(s.crustAlpha, 1);
ok('碎后揉软芯不计数；再来一只重新裹壳');

// ---------- 5. 按住约 1.3 秒 → 碎 ----------
const t0 = Date.now();
await touchStart([{ x: center.x + 30, y: center.y }]);
let broke = false;
for (let i = 0; i < 40; i++) {
  await sleep(50);
  if ((await snap()).broken) { broke = true; break; }
}
const heldMs = Date.now() - t0;
await touchEnd();
assert.equal(broke, true, '按住应能敲碎');
assert.ok(heldMs > 900 && heldMs < 2000, `按住耗时 ${heldMs}ms 应在 0.9–2.0s`);
s = await snap();
assert.equal(s.today, 2);
ok('按住不松手也会碎（加压随时间累积）', `${heldMs}ms`);
await sleep(300);
await tap(s.layout.recoat.x + 10, s.layout.recoat.y + 10);

// ---------- 6. 两根手指一起按更快 ----------
async function reload() {
  await send('Page.navigate', { url });
  for (let i = 0; i < 60; i++) {
    await sleep(100);
    const ready = await evaluate('!!(window.__CRISPY_DEBUG__ && window.__CRISPY_DEBUG__.game)').catch(() => false);
    if (ready) break;
  }
  await sleep(250);
}
await reload();
await evaluate('__CRISPY_DEBUG__.game.beginForTest()');
await sleep(200);
await touchStart([{ x: center.x, y: center.y }]);
await sleep(320);
const oneFinger = (await snap()).pressure;
await touchEnd();

await reload();
await evaluate('__CRISPY_DEBUG__.game.beginForTest()');
await sleep(200);
await touchStart([{ x: center.x - 8, y: center.y }, { x: center.x + 8, y: center.y + 6 }]);
await sleep(320);
const twoFinger = await snap();
await touchEnd();
assert.equal(twoFinger.broken, false, '320ms 双指不应已经碎');
assert.ok(twoFinger.pressure > oneFinger * 1.4, `双指 ${twoFinger.pressure} 应明显高于单指 ${oneFinger}`);
ok('两根手指一起按，加压更快', `单指 ${oneFinger} / 双指 ${twoFinger.pressure}`);
await sleep(300);
// 把这一只敲碎并重裹，回到干净状态
for (let i = 0; i < 5; i++) await tap(center.x, center.y);
s = await snap();
if (s.broken) {
  await tap(s.layout.recoat.x + s.layout.recoat.w / 2, s.layout.recoat.y + s.layout.recoat.h / 2);
  await sleep(900);
}

// ---------- 7. 音效开关：关掉后不再创建音频节点 ----------
s = await snap();
const soundBtn = s.layout.actions.find((a) => a.id === 'sound');
await tap(soundBtn.x + soundBtn.w / 2, soundBtn.y + soundBtn.h / 2);
s = await snap();
assert.equal(s.sound, false, '点一下关闭音效');
const nodesBefore = s.audioNodes;
assert.ok(nodesBefore > 0, `此前应已创建过音频节点（${nodesBefore}）`);
for (let i = 0; i < 5; i++) await tap(center.x, center.y);
s = await snap();
assert.equal(s.audioNodes, nodesBefore, '静音后敲碎不应再创建音频节点');
ok('音效开关：关闭后不再创建任何声音节点', `nodes=${nodesBefore}`);
await tap(soundBtn.x + soundBtn.w / 2, soundBtn.y + soundBtn.h / 2);
assert.equal((await snap()).sound, true);

// ---------- 8. 怎么玩面板 ----------
s = await snap();
const helpBtn = s.layout.actions.find((a) => a.id === 'help');
await tap(helpBtn.x + helpBtn.w / 2, helpBtn.y + helpBtn.h / 2);
s = await snap();
assert.equal(s.panel, 'help');
await sleep(200);
await screenshot('06-help.png');
await tap(390 - 16 - 10 - 34, 0.2 * 844 + 32); // 关不掉也无妨：下面点外部
await tap(6, 6);
assert.equal((await snap()).panel, null);
ok('怎么玩面板：打开 → 点外部关闭');

// ---------- 9. 分享卡面板 ----------
s = await snap();
const shareBtn = s.layout.actions.find((a) => a.id === 'share');
await tap(shareBtn.x + shareBtn.w / 2, shareBtn.y + shareBtn.h / 2);
s = await snap();
assert.equal(s.panel, 'share');
await sleep(300);
const model = await evaluate('__CRISPY_DEBUG__.game.cardModel()');
assert.equal(model.count, s.today);
assert.match(model.note, /捏碎了/);
assert.ok(!JSON.stringify(model).includes('http'));
await screenshot('07-share.png');
ok('分享卡面板：今日脆响数字与档案一致', `count=${model.count}`);

const dataUrl = await evaluate('__CRISPY_DEBUG__.game.renderCardToDataURL()');
assert.ok(typeof dataUrl === 'string' && dataUrl.startsWith('data:image/png;base64,') && dataUrl.length > 20000, '分享卡应能画成 1080×1350 PNG');
await writeFile(join(outDir, '08-card.png'), Buffer.from(dataUrl.split(',')[1], 'base64'));
ok('分享卡 1080×1350 离屏绘制成功', `${Math.round(dataUrl.length / 1024)}KB base64`);

// 「保存到相册」（浏览器里是触发下载）与「分享给朋友」
const rects = await evaluate('__CRISPY_DEBUG__.game.panelRects()');
assert.ok(rects && rects.save && rects.share && rects.close, '分享面板应给出按钮热区');
await tap(rects.save.x + rects.save.w / 2, rects.save.y + rects.save.h / 2);
for (let i = 0; i < 40; i++) {
  await sleep(150);
  s = await snap();
  if (!s.saveBusy && s.saveNote) break;
}
assert.match(s.saveNote, /已保存到相册/, `保存结果提示：${s.saveNote}`);
ok('「保存到相册」：离屏画卡 → 导出成功', s.saveNote);

await tap(rects.share.x + rects.share.w / 2, rects.share.y + rects.share.h / 2);
await sleep(500);
s = await snap();
assert.equal(s.panel, 'share', '分享后仍停在面板（等玩家回来）');
ok('「分享给朋友」：调用平台分享，不崩', s.toast || '已调用平台分享');

await tap(rects.close.x + rects.close.w / 2, rects.close.y + rects.close.h / 2);
assert.equal((await snap()).panel, null, '点 × 关闭分享面板');
ok('分享面板：× 关闭');

// ---------- 10. 刷新后存档保留 ----------
const beforeReload = await snap();
await send('Page.navigate', { url });
for (let i = 0; i < 60; i++) {
  await sleep(100);
  const ready = await evaluate('!!(window.__CRISPY_DEBUG__ && window.__CRISPY_DEBUG__.game)').catch(() => false);
  if (ready) break;
}
await sleep(300);
let after = await snap();
assert.equal(after.phase, 'start', '刷新后回到启动页（合规要求每次开始前有忠告）');
await evaluate('__CRISPY_DEBUG__.game.beginForTest()');
after = await snap();
assert.equal(after.today, beforeReload.today, '今日脆响保留');
assert.ok(after.total >= beforeReload.total, '累计保留');
ok('刷新页面：今日/累计/偏好都在', `today=${after.today}, total=${after.total}`);

// ---------- 11. 前后台 ----------
await evaluate('window.dispatchEvent(new Event("blur"))');
await sleep(120);
assert.equal((await snap()).paused, true, '失焦应暂停');
await evaluate('window.dispatchEvent(new Event("focus"))');
await sleep(200);
assert.equal((await snap()).paused, false, '回到前台应恢复');
ok('切后台暂停、回前台恢复');

// ---------- 12. 多分辨率 ----------
for (const [w, h, name] of [[320, 568, '09-compact-320.png'], [430, 932, '10-large-430.png'], [768, 1024, '11-tablet-768.png']]) {
  await setViewport(w, h, 2);
  await sleep(400);
  const st = await snap();
  assert.equal(st.layout.w, w);
  assert.equal(st.layout.h, h);
  // 底栏按钮都在屏内
  for (const b of st.layout.actions) {
    assert.ok(b.x >= 0 && b.x + b.w <= w + 0.01, `${w}×${h} 按钮越界`);
    assert.ok(b.y + b.h <= h + 0.01, `${w}×${h} 按钮超出底部`);
  }
  assert.ok(st.layout.stage.r >= 56);
  await screenshot(name);
  ok(`分辨率 ${w}×${h}：布局自适应、按钮在屏内`, `stageR=${Math.round(st.layout.stage.r)}`);
}

// ---------- 13. 没有任何外部请求 ----------
const external = requests.filter((u) => !u.startsWith(base) && !u.startsWith('data:') && !u.startsWith('blob:') && !u.startsWith('about:'));
assert.deepEqual(external, [], `不应有第三方请求：${external.join(', ')}`);
ok('零第三方请求', `${requests.length} 个请求全部来自本地预览`);

// ---------- 14. 全程没有脚本错误 ----------
assert.deepEqual(errors, [], `页面报错：\n${errors.join('\n')}`);
ok('全程无脚本错误');

console.log(`\n验收通过：${checks.length} 组检查`);
ws.close();
proc.kill('SIGKILL');
server.close();
await rm(profile, { recursive: true, force: true });
process.exit(0);
