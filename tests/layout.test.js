const test = require('node:test');
const assert = require('node:assert/strict');
const { computeLayout } = require('../src/render/layout.js');

const DEVICES = [
  { name: 'iPhone SE 1 (小屏)', width: 320, height: 568, safeTop: 20, safeBottom: 0, capsule: { top: 24, left: 216, width: 96, height: 32, bottom: 56, right: 312 } },
  { name: 'Android 360×640', width: 360, height: 640, safeTop: 24, safeBottom: 0, capsule: { top: 28, left: 256, width: 96, height: 32, bottom: 60, right: 352 } },
  { name: 'iPhone 8 375×667', width: 375, height: 667, safeTop: 20, safeBottom: 0, capsule: { top: 24, left: 271, width: 96, height: 32, bottom: 56, right: 367 } },
  { name: 'iPhone 13 390×844', width: 390, height: 844, safeTop: 47, safeBottom: 34, capsule: { top: 51, left: 286, width: 96, height: 32, bottom: 83, right: 382 } },
  { name: 'iPhone 15 Pro Max 430×932', width: 430, height: 932, safeTop: 59, safeBottom: 34, capsule: { top: 63, left: 326, width: 96, height: 32, bottom: 95, right: 422 } },
  { name: 'Android 412×915 打孔屏', width: 412, height: 915, safeTop: 32, safeBottom: 24, capsule: { top: 36, left: 308, width: 96, height: 32, bottom: 68, right: 404 } },
  { name: 'iPad 竖屏 768×1024', width: 768, height: 1024, safeTop: 24, safeBottom: 20, capsule: { top: 28, left: 664, width: 96, height: 32, bottom: 60, right: 760 } },
];

for (const d of DEVICES) {
  test(`布局成立：${d.name}`, () => {
    const L = computeLayout(d);
    assert.ok(L.titleY > 0 && L.titleY < L.card.y, '标题在卡片上方');
    assert.ok(L.headerTop >= (d.capsule ? d.capsule.bottom : d.safeTop), '标题不压状态栏/胶囊');
    assert.ok(L.card.y + L.card.h <= L.regionTop + 0.01, '卡片不压舞台');
    assert.ok(L.stage.r >= 56, `桃桃半径 ${L.stage.r} 太小`);
    assert.ok(L.hit.h >= 120, `按压热区 ${L.hit.h} 太小`);
    assert.ok(L.slotY > L.stage.y && L.slotY < L.regionBottom, '提示槽在舞台区域内');

    // 底栏按钮：在屏内、≥44、互不重叠、不压屏底安全区
    for (const b of L.actions) {
      assert.ok(b.h >= 44, '按钮高度 ≥ 44');
      assert.ok(b.x >= 0 && b.x + b.w <= d.width + 0.01, '按钮横向在屏内');
      assert.ok(b.y + b.h <= d.height - d.safeBottom + 0.01, '按钮不压底部安全区');
    }
    for (let i = 1; i < L.actions.length; i++) {
      assert.ok(L.actions[i].x >= L.actions[i - 1].x + L.actions[i - 1].w, '按钮不重叠');
    }

    // 再来一只按钮：在屏内、与底栏不重叠、高度 ≥ 44
    const rb = L.recoat;
    assert.ok(rb.h >= 44 && rb.x >= 0 && rb.x + rb.w <= d.width, '再来一只在屏内');
    assert.ok(rb.y + rb.h <= L.actions[0].y, '再来一只不压底栏');

    // 舞台不与底栏/卡片重叠
    assert.ok(L.stage.y >= L.card.y + L.card.h, '舞台在卡片下方');
    assert.ok(L.stage.y + L.stage.h <= L.actions[0].y + 0.01, '舞台不压底栏');
  });
}

test('长屏：舞台不会拉得过大；小屏：不会越界', () => {
  const tall = computeLayout({ width: 390, height: 1000, safeTop: 47, safeBottom: 34, capsule: null });
  assert.ok(tall.stage.r <= 136.01);
  const small = computeLayout({ width: 320, height: 480, safeTop: 20, safeBottom: 0, capsule: null });
  assert.ok(small.recoat.y >= 0 && small.actions[0].y > small.hit.y);
});
