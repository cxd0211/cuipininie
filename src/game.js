/**
 * 脆皮捏捏 · 游戏本体：状态机、输入路由、每帧更新与绘制。
 * 不直接碰 tt / window：平台能力全部来自 platform，纯规则来自 core/*，
 * 画面来自 render/*。这样同一份代码既能在抖音小游戏跑，也能在浏览器预览里被自动化验收。
 *
 * 生命周期：start（健康游戏忠告）→ play（完整糖壳 → 三级裂纹 → 咔嚓 → 软芯 → 再来一只）。
 */

const rules = require('./core/rules.js');
const profileLib = require('./core/profile.js');
const spring = require('./core/spring.js');
const { computeLayout, hitRect } = require('./render/layout.js');
const { THEME: T, fontOf } = require('./render/theme.js');
const hud = require('./render/hud.js');
const panels = require('./render/panels.js');
const { drawPeach, buildCracks } = require('./render/peach.js');
const { buildShareCardModel, drawCard, CARD_W, CARD_H } = require('./render/sharecard.js');
const { createSynth } = require('./audio/synth.js');
const { createHaptics } = require('./haptics.js');

const PHRASES_IDLE = ['敲一敲，听个响', '糖壳硬邦邦', '别松手，快到咔嚓啦', '焦糖脆壳，轻轻敲'];
const PHRASES_CORE = ['软芯软乎乎', '揉一揉，桃气冒出来', '碎完还能捏', '啵叽～'];
const GLYPHS = ['✦', '●', '♥', '✿', '♪', '＋'];

function smoothstep(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a || 1)));
  return t * t * (3 - 2 * t);
}

function createGame({ platform, config = {} }) {
  const L = () => computeLayout({
    width: platform.width,
    height: platform.height,
    safeTop: platform.safeTop,
    safeBottom: platform.safeBottom,
    capsule: platform.capsule,
  });

  const synth = createSynth(platform);
  const haptics = createHaptics(platform);
  const reducedMotion = !!platform.isLowEnd;

  let layout = L();
  let phase = 'start'; // 'start' | 'play'
  let panel = null; // null | 'help' | 'share'
  let running = false;
  let paused = false;
  let rafId = 0;
  let lastTs = 0;
  let acc = 0;
  let time = 0;

  const profile = loadProfile();

  const crisp = rules.createCrispState();
  const springState = spring.createSquishState();

  const view = {
    pressing: false,
    pointers: 0,
    pressX: 0,
    pressY: 0,
    dragX: 0,
    dragY: 0,
    holdTime: 0,
    cracks: [],
    shards: [],
    particles: [],
    floats: [],
    reaction: { text: '', ttl: 0, max: 1 },
    toast: { text: '', ttl: 0, max: 1 },
    pulse: 0,
    shake: { t: 0, amp: 0 },
    crustAlpha: 1,
    coreAlpha: 0,
    recoat: null,
    pressedId: '',
    saveBusy: false,
    saveNote: '',
    phraseIndex: 0,
    breaksThisSession: 0,
    lastReaction: '',
  };

  /* ------------------------------ 档案 ------------------------------ */

  function loadProfile() {
    const raw = platform.storageGet(profileLib.STORAGE_KEY);
    let parsed = null;
    try { parsed = raw ? JSON.parse(raw) : null; } catch { parsed = null; }
    return profileLib.normalizeProfile(parsed, profileLib.dateKey());
  }

  function saveProfile() {
    platform.storageSet(profileLib.STORAGE_KEY, JSON.stringify(profile));
  }

  /* ------------------------------ 输入入口 ------------------------------ */

  platform.onTouch({
    start: (points) => { for (const p of points) onDown(p); },
    move: (points) => { for (const p of points) onMove(p); },
    end: (points) => { for (const p of points) onUp(p); },
    cancel: (points) => { for (const p of points) onUp(p, true); },
  });

  // 右上角「更多 → 分享」：返回给平台的分享内容
  platform.onShareRequest(() => sharePayload());

  /* 每个手指各自记着自己的落点：'stage' | 'btn:sound' | 'btn:help' | 'btn:share' | 'recoat'。
     这样「一指按住舞台、另一指点按钮」时互不干扰，松手也不会把压力卡在按下状态。 */
  const pointerTargets = new Map();

  function refreshPressedId() {
    let id = '';
    for (const target of pointerTargets.values()) {
      if (target === 'stage') continue;
      id = target.replace(/^btn:/, '');
    }
    view.pressedId = id;
  }

  function onDown(p) {
    const x = p.x;
    const y = p.y;
    const pid = p.id === undefined ? 0 : p.id;

    if (phase === 'start') {
      if (hitRect(panels.startButton(layout), x, y, 14)) {
        beginPlay();
        pointerTargets.set(pid, 'start');
      }
      return;
    }

    if (panel === 'help') {
      const hit = panels.helpHit(layout, x, y);
      if (hit === 'close' || hit === 'primary' || hit === 'outside') closePanel();
      return;
    }

    if (panel === 'share') {
      const hit = panels.shareHit(layout, x, y);
      if (hit === 'close' || hit === 'outside') closePanel();
      else if (hit === 'save') saveShareCard();
      else if (hit === 'share') shareToFriend();
      return;
    }

    // 底栏按钮
    for (const b of layout.actions) {
      if (hitRect(b, x, y, 4)) {
        pointerTargets.set(pid, `btn:${b.id}`);
        refreshPressedId();
        return;
      }
    }

    // 再来一只
    if (crisp.broken && !view.recoat && hitRect(layout.recoat, x, y, 6)) {
      pointerTargets.set(pid, 'recoat');
      refreshPressedId();
      return;
    }

    // 舞台
    if (hitRect(layout.hit, x, y)) {
      if (view.recoat) return;
      pointerTargets.set(pid, 'stage');
      pressDown(p);
    }
  }

  function onMove(p) {
    const pid = p.id === undefined ? 0 : p.id;
    if (pointerTargets.get(pid) !== 'stage' || !view.pressing) return;
    const unit = Math.max(120, layout.stage.r * 1.7);
    const off = spring.dragToOffset(p.x - view.pressX, p.y - view.pressY, unit);
    view.dragX = off.x;
    view.dragY = off.y;
  }

  function onUp(p, cancelled = false) {
    const pid = p.id === undefined ? 0 : p.id;
    const target = pointerTargets.get(pid);
    pointerTargets.delete(pid);
    if (target === undefined) return;

    if (target === 'stage') {
      view.pointers = Math.max(0, view.pointers - 1);
      if (view.pointers === 0) {
        view.pressing = false;
        view.dragX = 0;
        view.dragY = 0;
        view.holdTime = 0;
        if (crisp.broken && !cancelled && profile.sound) synth.softRelease();
      }
      return;
    }

    if (target === 'start') return;

    refreshPressedId();
    if (cancelled) return;
    if (target === 'recoat') activate('recoat');
    else if (target.startsWith('btn:')) activate(target.slice(4));
  }

  function activate(id) {
    if (id === 'sound') toggleSound();
    else if (id === 'help') openPanel('help');
    else if (id === 'share') openPanel('share');
    else if (id === 'recoat') startRecoat();
  }

  /* ------------------------------ 流程 ------------------------------ */

  function beginPlay() {
    phase = 'play';
    view.pressedId = '';
    synth.unlock();
    profileLib.ensureToday(profile, profileLib.dateKey());
    saveProfile();
    platform.setKeepScreenOn(true);
    view.reaction.text = '糖壳桃桃，准备好了。';
    view.reaction.ttl = 2.2;
    view.reaction.max = 2.2;
  }

  function openPanel(kind) {
    synth.blip();
    panel = kind;
    view.pressedId = '';
    if (kind === 'share') { view.saveNote = ''; view.saveBusy = false; }
  }

  function closePanel() {
    panel = null;
    view.pressedId = '';
  }

  function toggleSound() {
    profile.sound = !profile.sound;
    saveProfile();
    if (profile.sound) synth.blip();
    toast(profile.sound ? '音效已开启' : '音效已关闭');
  }

  function pressDown(p) {
    if (view.recoat) return;
    const first = !view.pressing;
    view.pressing = true;
    view.pointers += 1;
    if (first) {
      view.pressX = p.x;
      view.pressY = p.y;
      view.dragX = 0;
      view.dragY = 0;
      view.holdTime = 0;
    }

    if (!crisp.broken) {
      const result = rules.addCrispPressure(crisp, rules.crispTap());
      handleCrisp(result, p.x, p.y, true);
    } else {
      // 碎后的软芯：只是揉一揉，不再计数
      if (profile.sound) synth.softPress(view.pointers >= 2);
      sayCore();
    }
  }

  /** 处理一次压力变化：新裂纹 / 碎裂。tap=true 表示这次是按下（放 tick 音）。 */
  function handleCrisp(result, x, y, tap = false) {
    for (const level of result.newLevels) addCrack(level, x, y);
    if (result.justBroke) {
      onBreak(x, y);
      return;
    }
    if (result.newLevels.length) {
      const top = result.newLevels[result.newLevels.length - 1];
      if (profile.sound) synth.crack(top);
      haptics.pulse('crack', profile.sound && profile.haptic);
      view.reaction.text = top >= 3 ? '就差一下！' : top === 2 ? '裂开两道啦' : '咔，裂了一道';
      view.reaction.ttl = 1.6;
      view.reaction.max = 1.6;
    } else if (tap) {
      if (profile.sound) synth.tick(0);
      if (view.phraseIndex++ % 3 === 0) say(PHRASES_IDLE);
    }
  }

  function addCrack(level, x, y) {
    const st = layout.stage;
    const ox = 160 + ((x - st.cx) / Math.max(1, st.r)) * 160;
    const oy = 160 + ((y - st.cy) / Math.max(1, st.r)) * 160;
    view.cracks.push({ lines: buildCracks(level, ox, oy), progress: 0 });
  }

  function onBreak(x, y) {
    view.breaksThisSession += 1;
    const res = profileLib.addBreak(profile, { today: profileLib.dateKey() });
    saveProfile();

    if (profile.sound) synth.shatter();
    haptics.pulse('break', profile.sound && profile.haptic);

    view.cracks = [];
    // 糖壳碎了：立刻换成软芯桃气包（裂纹清空，壳层隐藏）
    view.crustAlpha = 0;
    view.coreAlpha = 1;
    view.recoat = null;
    spawnShards();
    spawnBurst(reducedMotion ? 6 : 16, false);
    view.floats.push({
      text: '咔嚓！', x: layout.stage.cx, y: layout.stage.cy - layout.stage.r * 0.98,
      vy: -46, life: 1.0, max: 1.0, size: layout.compact ? 30 : 38,
    });
    view.pulse = 1;
    view.shake = { t: 0.24, amp: reducedMotion ? 0 : 7 };
    view.reaction.text = `今日第 ${res.count} 只，碎了！`;
    view.reaction.ttl = 2;
    view.reaction.max = 2;

    if (res.justFilled) {
      if (profile.sound) synth.celebrate();
      toast(`今日 ${profileLib.DAILY_GOAL} 只满格啦！想敲还可以继续～`, 3.2);
      spawnBurst(reducedMotion ? 10 : 28, true);
    }
  }

  function startRecoat() {
    if (!crisp.broken || view.recoat) return;
    view.pressedId = '';
    if (profile.sound) synth.wrap();
    view.recoat = { t: 0, dur: 0.62, reset: false };
    view.reaction.text = '重新裹壳中…';
    view.reaction.ttl = 1;
    view.reaction.max = 1;
  }

  /* ------------------------------ 音效 / 文案小工具 ------------------------------ */

  function say(list) {
    const text = list[view.phraseIndex % list.length];
    view.reaction.text = text;
    view.reaction.ttl = 1.3;
    view.reaction.max = 1.3;
  }

  function sayCore() {
    view.phraseIndex += 1;
    say(PHRASES_CORE);
  }

  function toast(text, seconds = 1.8) {
    view.toast.text = text;
    view.toast.ttl = seconds;
    view.toast.max = seconds;
  }

  /* ------------------------------ 粒子 ------------------------------ */

  function spawnBurst(count, spread) {
    const st = layout.stage;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.9;
      const radius = (spread ? 0.45 : 0.3) * st.r * (0.4 + Math.random() * 0.6);
      const speed = (spread ? 150 : 90) * (0.5 + Math.random());
      view.particles.push({
        x: st.cx + Math.cos(angle) * radius,
        y: st.cy + Math.sin(angle) * radius * 0.8,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 60,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() * 2 - 1) * 5,
        size: (layout.compact ? 11 : 13) + Math.random() * 7,
        color: T.confetti[i % T.confetti.length],
        glyph: GLYPHS[Math.floor(Math.random() * GLYPHS.length)],
        life: spread ? 1.0 + Math.random() * 0.4 : 0.7 + Math.random() * 0.3,
        max: spread ? 1.4 : 1.0,
      });
    }
  }

  function spawnShards() {
    const st = layout.stage;
    const count = reducedMotion ? 6 : 12;
    for (let i = 0; i < count; i++) {
      // 从壳面各处炸开：角度均匀带抖动，起点落在壳的外圈
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const startR = st.r * (0.5 + Math.random() * 0.28);
      const speed = 190 + Math.random() * 260;
      const size = (layout.compact ? 12 : 15) + Math.random() * (layout.compact ? 16 : 20);
      view.shards.push({
        x: st.cx + Math.cos(angle) * startR,
        y: st.cy + Math.sin(angle) * startR * 0.95,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 190,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() * 2 - 1) * 10,
        size,
        shape: Math.floor(Math.random() * 4),
        color: T.crust[Math.floor(Math.random() * (T.crust.length - 1))],
        life: 1.2 + Math.random() * 0.35,
      });
    }
  }

  /* ------------------------------ 分享 ------------------------------ */

  function sharePayload() {
    return {
      title: '脆皮捏捏 · 咔嚓一下，烦恼碎掉',
      desc: profileLib.buildShareText(profile, { gameName: config.gameName || '脆皮捏捏', url: '' }),
      query: 'from=share',
      templateId: config.shareTemplateId || '',
    };
  }

  function shareToFriend() {
    const payload = sharePayload();
    platform.share(payload, (ok, err) => {
      view.pressedId = '';
      if (ok) toast('分享已发出，谢谢你把咔嚓声递出去');
      else if (err && /cancel/i.test(String(err.errMsg || err.message || ''))) toast('已取消分享');
      else toast('分享没成功，可以试试保存图片');
    });
  }

  function saveShareCard() {
    if (view.saveBusy) return;
    view.saveBusy = true;
    view.saveNote = '';
    const off = platform.createOffscreenCanvas(CARD_W, CARD_H);
    if (!off) {
      view.saveBusy = false;
      view.saveNote = '这台设备暂时不能保存图片';
      return;
    }
    const octx = off.getContext('2d');
    try {
      octx.save();
      octx.clearRect(0, 0, CARD_W, CARD_H);
      drawCard(octx, cardModel());
      octx.restore();
    } catch (err) {
      view.saveBusy = false;
      view.saveNote = '卡片画失败了，稍后再试';
      return;
    }
    platform.saveCanvasToAlbum(off, CARD_W, CARD_H, (ok, err) => {
      view.saveBusy = false;
      if (ok) view.saveNote = '已保存到相册，去发个抖音吧';
      else if (err && /cancel|deny|denied|auth/i.test(String(err.errMsg || err.message || ''))) view.saveNote = '没拿到相册权限，可以在设置里打开';
      else if (err && /saveImageToPhotosAlbum/i.test(String(err.errMsg || ''))) view.saveNote = '保存失败，可以多试一次';
      else view.saveNote = '这台设备暂时不能保存图片';
    });
  }

  function cardModel() {
    return buildShareCardModel({
      count: profile.daily.count,
      date: profileLib.dateKey(),
      goal: profileLib.DAILY_GOAL,
      gameName: config.gameName || '脆皮捏捏',
    });
  }

  /* ------------------------------ 更新 ------------------------------ */

  function update(dt) {
    time += dt;

    if (phase === 'play' && !panel) {
      // 按住持续加压
      if (view.pressing && !crisp.broken && !view.recoat) {
        const amount = rules.crispFramePressure(dt, view.pointers);
        const result = rules.addCrispPressure(crisp, amount);
        handleCrisp(result, view.pressX, view.pressY, false);
      }
    }

    // 弹簧目标
    let target = 0;
    if (view.pressing) {
      if (crisp.broken) target = 0.46 + Math.min(0.34, (view.pointers - 1) * 0.3);
      else target = 0.42 + 0.4 * (crisp.pressure / rules.CRISP_BREAK_AT) + (view.pointers >= 2 ? 0.16 : 0);
      target = Math.min(1.05, target);
    }
    if (view.recoat) target = Math.max(0, 0.55 * (1 - view.recoat.t / view.recoat.dur));
    spring.stepSquish(springState, dt, target, { reduced: reducedMotion });

    // 裂纹长出来
    for (const crack of view.cracks) {
      if (crack.progress < 1) crack.progress = Math.min(1, crack.progress + dt / 0.22);
    }

    // 重新裹壳
    if (view.recoat) {
      const r = view.recoat;
      r.t += dt;
      const k = Math.min(1, r.t / r.dur);
      view.crustAlpha = smoothstep(0, 0.72, k);
      view.coreAlpha = 1 - smoothstep(0.3, 1, k);
      if (!r.reset && k >= 0.72) {
        r.reset = true;
        rules.resetCrispState(crisp);
        view.cracks = [];
        view.shards = [];
      }
      if (k >= 1) {
        view.recoat = null;
        view.crustAlpha = 1;
        view.coreAlpha = 0;
        view.reaction.text = '新的一只裹好啦';
        view.reaction.ttl = 1.4;
        view.reaction.max = 1.4;
      }
    }

    // 壳片
    for (let i = view.shards.length - 1; i >= 0; i--) {
      const s = view.shards[i];
      s.vy += 1500 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.rot += s.vr * dt;
      s.life -= dt;
      if (s.life <= 0 || s.y > layout.H + 60) view.shards.splice(i, 1);
    }

    // 粒子
    for (let i = view.particles.length - 1; i >= 0; i--) {
      const p = view.particles[i];
      p.vy += 620 * dt;
      p.vx *= 0.985;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      p.life -= dt;
      if (p.life <= 0) view.particles.splice(i, 1);
    }

    // 浮字
    for (let i = view.floats.length - 1; i >= 0; i--) {
      const f = view.floats[i];
      f.y += f.vy * dt;
      f.vy *= 0.94;
      f.life -= dt;
      if (f.life <= 0) view.floats.splice(i, 1);
    }

    if (view.reaction.ttl > 0) view.reaction.ttl = Math.max(0, view.reaction.ttl - dt);
    if (view.toast.ttl > 0) view.toast.ttl = Math.max(0, view.toast.ttl - dt);
    if (view.pulse > 0) view.pulse = Math.max(0, view.pulse - dt * 2.6);
    if (view.shake.t > 0) view.shake.t = Math.max(0, view.shake.t - dt);
  }

  /* ------------------------------ 绘制 ------------------------------ */

  function draw() {
    const ctx = platform.ctx;
    const dpr = platform.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, layout.W, layout.H);

    if (phase === 'start') {
      panels.drawStart(ctx, layout, {
        copyrightNo: config.copyrightNo || '',
        pressed: view.pressedId === 'start',
        time,
      });
      hud.drawCapsulePlaceholder(ctx, layout);
      return;
    }

    hud.drawBackground(ctx, layout, time);

    ctx.save();
    if (view.shake.t > 0 && view.shake.amp > 0) {
      const k = view.shake.t / 0.24;
      ctx.translate((Math.random() * 2 - 1) * view.shake.amp * k, (Math.random() * 2 - 1) * view.shake.amp * k);
    }

    hud.drawHeader(ctx, layout, { title: config.gameName || '脆皮捏捏', subtitle: '咔嚓一下，烦恼碎掉。' });

    const goal = profileLib.goalState(profile.daily.count, profileLib.DAILY_GOAL);
    hud.drawStatCard(ctx, layout, {
      today: goal.count,
      total: profile.total,
      dateChip: profileLib.formatDateChip(profileLib.dateKey()),
      goal: profileLib.DAILY_GOAL,
      percent: goal.percent,
      full: goal.full,
      pulse: view.pulse,
    });

    hud.drawStagePad(ctx, layout, { time, pulse: crisp.pressure / 100 });
    hud.drawShadow(ctx, layout, springState.amount);

    const pose = spring.squishPose(springState.amount, view.dragX, view.dragY, reducedMotion);
    const idle = 1 + Math.sin(time * 1.7) * 0.008;
    const st = layout.stage;
    ctx.save();
    ctx.translate(st.cx + pose.x, st.cy + pose.y);
    ctx.rotate((pose.rotate * Math.PI) / 180);
    ctx.scale(pose.scaleX * idle, pose.scaleY / idle);
    drawPeach(ctx, {
      r: st.r,
      press: springState.amount,
      crustAlpha: view.crustAlpha,
      coreAlpha: view.coreAlpha,
      cracks: view.cracks,
      reduced: reducedMotion,
    });
    ctx.restore();

    drawShards(ctx);
    drawParticles(ctx);
    drawFloats(ctx);
    drawReaction(ctx);

    // 提示 / 再来一只
    if (crisp.broken && !view.recoat) {
      hud.drawRecoat(ctx, layout, { pressed: view.pressedId === 'recoat', pulse: view.pulse });
    } else if (!crisp.broken) {
      const fade = view.recoat ? 0 : 1;
      hud.drawHint(ctx, layout, { main: '按住 · 敲开糖壳', sub: '连点也行 · 两根手指更快', alpha: fade });
    }

    // 底栏
    for (const b of layout.actions) {
      const id = b.id;
      const def = id === 'share'
        ? { label: '分享卡', icon: 'share' }
        : id === 'help'
          ? { label: '怎么玩', icon: 'help' }
          : { label: profile.sound ? '音效·开' : '音效·关', icon: 'sound', badge: profile.sound ? 'on' : 'off' };
      hud.drawActionButton(ctx, b, { ...def, pressed: view.pressedId === id });
    }

    hud.drawToast(ctx, layout, { text: view.toast.text, alpha: Math.min(1, view.toast.ttl / 0.3) });

    ctx.restore();

    hud.drawCapsulePlaceholder(ctx, layout);

    if (panel === 'help') panels.drawHelp(ctx, layout, { pressed: view.pressedId });
    else if (panel === 'share') {
      panels.drawShare(ctx, layout, {
        model: cardModel(),
        pressed: view.pressedId,
        busy: view.saveBusy,
        note: view.saveNote,
      });
    }
  }

  function drawShards(ctx) {
    for (const s of view.shards) {
      const alpha = Math.min(1, s.life / 0.3);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      ctx.fillStyle = s.color;
      ctx.strokeStyle = T.ink;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      const z = s.size;
      ctx.beginPath();
      if (s.shape === 0) { ctx.moveTo(-z * 0.5, -z * 0.35); ctx.lineTo(z * 0.45, -z * 0.5); ctx.lineTo(z * 0.55, z * 0.25); ctx.lineTo(-z * 0.15, z * 0.55); }
      else if (s.shape === 1) { ctx.moveTo(-z * 0.55, -z * 0.2); ctx.lineTo(z * 0.2, -z * 0.55); ctx.lineTo(z * 0.6, z * 0.2); ctx.lineTo(-z * 0.1, z * 0.45); }
      else if (s.shape === 2) { ctx.moveTo(-z * 0.3, -z * 0.55); ctx.lineTo(z * 0.55, -z * 0.1); ctx.lineTo(z * 0.15, z * 0.55); ctx.lineTo(-z * 0.55, z * 0.1); }
      else { ctx.moveTo(-z * 0.5, -z * 0.45); ctx.lineTo(z * 0.5, -z * 0.3); ctx.lineTo(z * 0.25, z * 0.5); ctx.lineTo(-z * 0.4, z * 0.35); }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // 折面高光
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.moveTo(-z * 0.2, -z * 0.3);
      ctx.lineTo(z * 0.2, -z * 0.35);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function drawParticles(ctx) {
    for (const p of view.particles) {
      const alpha = Math.min(1, p.life / (p.max * 0.5));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.font = fontOf(p.size, 700);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.glyph, 0, 0);
      ctx.restore();
    }
  }

  function drawFloats(ctx) {
    for (const f of view.floats) {
      const k = f.life / f.max;
      const alpha = Math.min(1, k * 1.6);
      const scale = 1 + (1 - k) * 0.35;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(f.x, f.y);
      ctx.scale(scale, scale);
      ctx.font = fontOf(f.size, 700, 'display');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 6;
      ctx.strokeStyle = T.cream;
      ctx.lineJoin = 'round';
      ctx.strokeText(f.text, 0, 0);
      ctx.fillStyle = T.accentDeep;
      ctx.fillText(f.text, 0, 0);
      ctx.restore();
    }
  }

  function drawReaction(ctx) {
    if (view.reaction.ttl <= 0 || !view.reaction.text) return;
    const alpha = Math.min(1, view.reaction.ttl / 0.35);
    const st = layout.stage;
    const y = Math.max(layout.regionTop + 16, st.y - 8);
    const size = layout.compact ? 12 : 13;
    const w = hud.measure(ctx, view.reaction.text, size, 600) + 30;
    const x = layout.W / 2;
    ctx.save();
    ctx.globalAlpha = alpha;
    hud.rr(ctx, x - w / 2, y - 14, w, 28, 14);
    ctx.fillStyle = 'rgba(255, 252, 245, 0.94)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(214, 150, 60, 0.28)';
    ctx.lineWidth = 1;
    ctx.stroke();
    hud.drawText(ctx, view.reaction.text, x, y + 4.5, { size, weight: 600, color: T.accentDeep, align: 'center' });
    ctx.restore();
  }

  /* ------------------------------ 循环与生命周期 ------------------------------ */

  function frame(ts) {
    if (!running) return;
    rafId = platform.raf(frame);
    if (paused) return;
    if (!lastTs) { lastTs = ts; return; }

    if (platform.isLowEnd && !layout.compact) {
      // 低端机：隔帧更新，稳定 ~30fps，省电也少发热
      acc += (ts - lastTs) / 1000;
      lastTs = ts;
      if (acc < 0.03) return;
      const dt = Math.min(acc, 0.08);
      acc = 0;
      update(dt); draw();
      return;
    }

    const dt = Math.min(Math.max((ts - lastTs) / 1000, 0), 0.08);
    lastTs = ts;
    update(dt);
    draw();
  }

  function start() {
    if (running) return;
    running = true;
    lastTs = 0;

    platform.onHide(() => {
      paused = true;
      saveProfile();
      haptics.cancel();
    });
    platform.onShow(() => {
      paused = false;
      lastTs = 0;
      const today = profileLib.dateKey();
      if (profile.daily.date !== today) {
        profileLib.ensureToday(profile, today);
        saveProfile();
        if (phase === 'play') toast('新的一天，今日脆响从 0 开始');
      }
    });
    if (typeof platform.onResize === 'function') {
      platform.onResize(() => { layout = L(); });
    }

    rafId = platform.raf(frame);
  }

  function stop() {
    running = false;
    if (rafId) platform.cancelRaf(rafId);
  }

  return {
    start,
    stop,
    /** 自动化验收用的只读快照。 */
    snapshot() {
      return {
        phase,
        panel,
        pressure: Math.round(crisp.pressure * 10) / 10,
        level: crisp.level,
        broken: crisp.broken,
        today: profile.daily.count,
        total: profile.total,
        goal: profileLib.DAILY_GOAL,
        sound: profile.sound,
        haptic: profile.haptic,
        date: profile.daily.date,
        spring: Math.round(springState.amount * 1000) / 1000,
        cracks: view.cracks.length,
        shards: view.shards.length,
        particles: view.particles.length,
        floats: view.floats.length,
        recoat: !!view.recoat,
        crustAlpha: Math.round(view.crustAlpha * 100) / 100,
        coreAlpha: Math.round(view.coreAlpha * 100) / 100,
        toast: view.toast.ttl > 0 ? view.toast.text : '',
        reaction: view.reaction.ttl > 0 ? view.reaction.text : '',
        saveNote: view.saveNote,
        saveBusy: view.saveBusy,
        paused,
        audioNodes: synth.created,
        breaks: view.breaksThisSession,
        layout: {
          w: layout.W, h: layout.H,
          stage: { cx: layout.stage.cx, cy: layout.stage.cy, r: layout.stage.r },
          hit: layout.hit, recoat: layout.recoat, actions: layout.actions, card: layout.card, capsule: layout.capsule,
        },
      };
    },
    /** 验收用：跳到开始游戏（等价于点「开始捏捏」）。 */
    beginForTest() { if (phase === 'start') beginPlay(); },
    /** 验收用：直接走一遍触摸路由（截图工具也用它摆出裂纹/碎裂/弹层状态）。 */
    debugTouch(type, x, y) {
      const p = { id: 1, x, y };
      if (type === 'down') onDown(p);
      else if (type === 'move') onMove(p);
      else onUp(p);
    },
    /** 验收用：读分享面板的卡片文案模型。 */
    cardModel,
    /** 验收用：当前弹层里各按钮的热区（画布没有 DOM，测试靠它点按钮）。 */
    panelRects() {
      if (panel === 'share') {
        const s = panels.shareLayout(layout);
        return { close: s.close, save: s.save, share: s.share, card: s.card };
      }
      return null;
    },
    /** 验收用：生成分享卡到离屏画布并返回 dataURL（仅浏览器）。 */
    renderCardToDataURL() {
      const off = platform.createOffscreenCanvas(CARD_W, CARD_H);
      if (!off) return '';
      const octx = off.getContext('2d');
      octx.clearRect(0, 0, CARD_W, CARD_H);
      drawCard(octx, cardModel());
      try { return off.toDataURL ? off.toDataURL('image/png') : ''; } catch { return ''; }
    },
  };
}

module.exports = { createGame, PHRASES_IDLE, PHRASES_CORE };
