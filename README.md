# 脆皮捏捏

> 敲开糖壳，咔嚓一下。
> 抖音小游戏：按住或连点糖壳桃桃的焦糖脆壳，三级裂纹逐级爬开，满 100「咔嚓」碎掉，露出软芯桃气包——再揉一揉，或者点「再来一只」重新裹壳。

从 H5 原型 [`nieniele`](https://github.com/xudongdedong1988/nieniele)（捏捏乐 · 软乎乎解压屋 v1.1）移植而来，**只保留并聚焦「脆皮捏捏」这一个玩法**。
原生 Canvas 2D，**零引擎、零第三方依赖、零图片/音频资源、零网络请求**；主包 20 个文件 ≈ 123KB。

| 启动页（含健康游戏忠告） | 主场景 | 三级裂纹 | 咔嚓碎开 |
| --- | --- | --- | --- |
| ![启动页](docs/screenshots/01-start.png) | ![主场景](docs/screenshots/02-play.png) | ![裂纹](docs/screenshots/03-cracks.png) | ![碎裂](docs/screenshots/04-broken.png) |

| 怎么玩 | 分享卡面板 | 分享卡 1080×1350 | 小屏 320 |
| --- | --- | --- | --- |
| ![帮助](docs/screenshots/06-help.png) | ![分享面板](docs/screenshots/07-share.png) | ![分享卡](docs/screenshots/08-card.png) | ![320](docs/screenshots/09-compact-320.png) |

---

## 交付文档（先看这三份）

| 文档 | 内容 |
| --- | --- |
| [docs/01-平台差异.md](docs/01-平台差异.md) | H5 → 抖音小游戏的逐项差异（运行环境、画布、触摸、声音、震动、存储、分享、适配、包体、审核），每条都注明平台文档来源与核实日期 |
| [docs/02-技术改造.md](docs/02-技术改造.md) | 架构与模块表、适配层接口、逐文件改造清单（移植/重写/删除）、性能设计、有意改动、扩展点、已知限制 |
| [docs/03-测试清单.md](docs/03-测试清单.md) | 自动化覆盖（62 单测 + 20 浏览器验收）+ 真机手测清单（S/G/L/D/A/F/R 七组，带优先级）+ 30 分钟快速回归 |
| [docs/04-提审清单.md](docs/04-提审清单.md) | 账号/资质/备案/代码要改的 3 处/素材/提审流程/常见驳回/广告红线 |

---

## 玩法与数值（与原型一致）

| 项 | 值 |
| --- | --- |
| 按一下 | +20 压力 |
| 按住 | +62 / 秒（双指 ×1.8，积分 dt 上限 0.25s） |
| 裂纹 | 25 / 50 / 75 三级，从手指下长出来、保留不消失 |
| 碎裂 | 满 100；连点 5 下，或按住约 1.29 秒（双指约 0.9 秒） |
| 计数 | 碎裂那一下 今日脆响 +1、累计 +1；揉软芯、重新裹壳不加 |
| 今日目标 | 10 只满格（满格后继续敲，不设上限）；过本机零点只清今日 |
| 存档 | `tt.setStorageSync` 键 `cuipininie.profile.v1`：今日 / 累计 / 音效 / 震动 / 首次日期 |
| 反馈 | 合成音（按下小「咔」/ 三级脆响 / 多层咔嚓 + 低频 / 裹壳沙沙 / 软芯啾啾）、震动（裂纹 1 下、碎裂 3 拍）、壳片 12 片、粒子、浮字「咔嚓！」 |

---

## 在抖音开发者工具里跑

1. 安装「抖音开发者工具」。
2. 导入项目 → 目录选 **`脆皮捏捏`**（根目录就是 `game.js` / `game.json` / `project.config.json`，不用再选子目录）。
3. 把 `project.config.json` 的 `appid` 换成你的小游戏 appid（没有 appid 时可先在工具里用测试模式试跑，视工具版本而定）。
4. 编译 → 模拟器/真机预览。

> `docs/ tests/ tools/ preview/ package.json` 是开发文件，不在小游戏上传类型白名单里，IDE 不会打包它们；包内实际只有 `game.js`、`game.json`、`project.config.json`、`src/**/*.js`。

**上线前要改的 3 处**（详见 `docs/04-提审清单.md` §4）：

```js
// src/config.js
gameName: '脆皮捏捏',   // 与后台、软著一致
copyrightNo: '',        // ← 填软著登记号，启动页会显示「软著登记号：…」
shareTemplateId: '',    // ← 可选，后台分享配置的模板 id
```

---

## 本地预览与测试（不需要装任何依赖）

```bash
cd ~/Desktop/项目/源码项目/cuipininie
node tools/bundle.mjs     # 打包 preview/bundle.js（浏览器里跑的就是要上传的同一份源码）
node tools/serve.mjs      # → http://127.0.0.1:4173/preview/  （手机同 WiFi：http://<电脑IP>:4173/preview/）
npm test                  # 62 个 Node 单测
npm run check             # 静态检查：平台隔离 / 无外链 / 包体 / 合规文案
npm run test:browser      # 真实 Chrome（CDP 驱动，不装 Playwright）20 组检查 + 截图
```

- 浏览器预览由 `src/platform/web.js` 提供平台能力（canvas / localStorage / AudioContext / navigator.vibrate / 下载保存），并**模拟抖音的顶部安全区与右上角胶囊**（画面上虚线「胶囊区」），所以布局与真机一致。
- 预览页的 `window.__CRISPY_DEBUG__` 只挂浏览器端（`platform.name === 'web'`），方便自动化验收：`game.snapshot()`、`game.debugTouch('down', x, y)`、`game.panelRects()`、`game.cardModel()`、`game.renderCardToDataURL()`。
- 截图工具：`node tools/shoot.mjs --serve --w 390 --h 844 --dpr 2 --out /tmp/x.png --eval "__CRISPY_DEBUG__.game.beginForTest()"`。

最近一次结果（2026-12-26）：

| 命令 | 结果 |
| --- | --- |
| `npm test` | **62 / 62 通过**（规则 6、档案 7、弹簧 4、布局 8、音效与震动 5、分享卡与文案 5、游戏流程 16、tt 适配层 11） |
| `npm run check` | 全部通过；包体 20 文件 **122.8KB**（主包上限 4MB、总包 20MB） |
| `npm run test:browser` | **20 / 20 组通过**，全程无脚本错误、零第三方请求、无外部请求 |
| 真机 / 抖音开发者工具 | ⬜ **尚未跑**：本机没有 IDE 与 appid，tt 路径靠「假 tt 适配层单测」覆盖；真机项见 `docs/03-测试清单.md` §2 |

---

## 目录

```text
game.js / game.json / project.config.json   抖音小游戏入口、配置、工程
src/config.js        上线前要改的 3 项
src/main.js          装配 platform + game
src/game.js          状态机、输入路由、更新、绘制
src/haptics.js       震动节拍（裂纹 1 下 / 碎裂 3 拍）
src/core/            纯规则（可从原点运行）：rules 压力与阈值、profile 档案、spring 弹簧
src/audio/synth.js   合成音效（Web Audio 最小交集，无音频文件）
src/platform/        douyin.js（唯一碰 tt.* 的地方）/ web.js（预览）/ index.js（探测）
src/render/          theme / layout / peach（手绘桃桃）/ hud / panels / sharecard
preview/             浏览器预览壳（index.html + 生成的 bundle.js）
tools/               bundle / serve / check / shoot
tests/               Node 单测 + 假平台 + 假 tt + Chrome 验收
docs/                01 平台差异 · 02 技术改造 · 03 测试清单 · 04 提审清单 · screenshots/
```

---

## 与原型的关系

| | 原型：捏捏乐（H5） | 本项目：脆皮捏捏（抖音小游戏） |
| --- | --- | --- |
| 形态 | 零依赖 H5 互动小站（Cloudflare Worker） | 抖音小游戏（client-only，无服务器） |
| 玩法 | 软捏捏 5 只 + 脆皮捏捏（双模式） | 只有脆皮捏捏 |
| 渲染 | DOM + 内联 SVG + CSS 动画 | Canvas 2D 手绘（同一套 320 画板坐标与配色） |
| 存储 | `localStorage` · `nieniele.profile.v1` | `tt.setStorageSync` · `cuipininie.profile.v1` |
| 分享 | 系统分享带图 / 下载 PNG | `tt.shareAppMessage`（图文走后台配置）+ 分享卡存相册 |
| 线上 | nieniele.xudongdedong.workers.dev | 未上线（等 appid、软著号与提审） |

原项目**保持不动**：新项目是独立目录、独立代码、独立存储键，不共享构建，也不改写 `nieniele`。

---

## 许可证

[MIT](LICENSE) © 2026 Xudong Chen
