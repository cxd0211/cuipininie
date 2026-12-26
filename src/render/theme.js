/**
 * 配色与字体：沿用原型的奶油纸 + 焦糖糖壳视觉，只保留「脆皮捏捏」一套主题。
 * 全部是画布上直接用的颜色字符串，不依赖 CSS 变量。
 */

const THEME = {
  ink: '#4A342E',
  inkSoft: '#7C6358',
  inkFaint: '#A9917F',
  paper: '#FFF7EC',
  paperWarm: '#FFEFD8',
  card: '#FFFCF5',
  cardLine: '#F2E2CA',
  accent: '#F3A63C',
  accentDeep: '#8A4A12',
  butter: '#FFD76E',
  soft: '#FFEECF',
  stageA: '#FFF8E9',
  stageB: '#FFDD9C',
  glow: '#FFC66B',
  white: '#FFFFFF',
  dark: '#3E2D27',
  cream: '#FFF8EC',
  pink: '#FF86A8',
  pinkDeep: '#B12F5C',
  leaf: '#8FBF63',
  crust: ['#FFE7A8', '#F5C35D', '#C87A29', '#8E4A14'],
  confetti: ['#F5AE45', '#FFD878', '#C97A2B', '#FFF9E8', '#FF86A8'],
  shadow: 'rgba(140, 88, 30, 0.16)',
  overlay: 'rgba(62, 45, 39, 0.42)',
  danger: '#D4685A',
};

const FONT = {
  display: '"Yuanti SC", "Hiragino Maru Gothic ProN", "YouYuan", "PingFang SC", "Microsoft YaHei", sans-serif',
  sans: '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", sans-serif',
};

/** 统一组装 font 字符串：weight 用 400 / 500 / 600 / 700。 */
function fontOf(size, weight = 500, family = 'sans') {
  return `${weight} ${size}px ${family === 'display' ? FONT.display : FONT.sans}`;
}

module.exports = { THEME, FONT, fontOf };
