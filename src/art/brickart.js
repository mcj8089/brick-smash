/**
 * ============================================================================
 * brickart.js —— 砖块 3D 造型与材质渲染
 * ----------------------------------------------------------------------------
 * 砖块模型：长方体砌砖（比例约 2.7:1:1），8 顶点 6 面；碎片模型：小砖块。
 * 渲染：在原作多边形管线（法线光照 + 透视投影 + 深度排序 + 相机淡出）之上，
 * 对每个可见面做「材质二次加工」：
 *  · 砖面砌纹：按 (u,v) 面内参数化绘制砂浆缝 + 错缝横线
 *  · 风化斑驳：种子随机的暗斑/亮斑（同砖稳定不闪）
 *  · 铁甲砖：正面/侧面钢带包边 + 铆钉
 *  · 鎏金砖：外发光描边 + 内侧高光棱线
 *  · 余血勾缝：对齐原作 strokeWidth「胶水」机制，用砂浆色描边表现剩余血量
 * 所有造型为完整设计化材质表现（非几何拼凑）。
 * ============================================================================
 */

const TAU = Math.PI * 2;
const lerp = (a, b, t) => (b - a) * t + a;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/**
 * 构建砖块长方体模型（原点为中心）
 * @param {number} hx 半长（长度方向半宽）
 * @param {number} hy 半高
 * @param {number} hz 半厚
 */
export function makeBrickModel(hx, hy, hz) {
  return {
    vertices: [
      { x: -hx, y: -hy, z:  hz },  // 0 前左上
      { x:  hx, y: -hy, z:  hz },  // 1 前右上
      { x:  hx, y:  hy, z:  hz },  // 2 前右下
      { x: -hx, y:  hy, z:  hz },  // 3 前左下
      { x: -hx, y: -hy, z: -hz },  // 4 后左上
      { x:  hx, y: -hy, z: -hz },  // 5 后右上
      { x:  hx, y:  hy, z: -hz },  // 6 后右下
      { x: -hx, y:  hy, z: -hz },  // 7 后左下
    ],
    polys: [
      { vIndexes: [0, 1, 2, 3], kind: 'front'  },   // z+ 砖面
      { vIndexes: [5, 4, 7, 6], kind: 'back'   },   // z-
      { vIndexes: [4, 5, 1, 0], kind: 'top'    },   // y-
      { vIndexes: [3, 2, 6, 7], kind: 'bottom' },   // y+
      { vIndexes: [1, 5, 6, 2], kind: 'right'  },   // x+
      { vIndexes: [4, 0, 3, 7], kind: 'left'   },   // x-
    ],
  };
}

/** 碎片模型：小砖块（原作碎片为等比小立方体系，保持同管线） */
export function makeFragModel(s) {
  return makeBrickModel(s * 1.25, s * 0.62, s * 0.62);
}

/* --------------------------- 面内参数化工具 --------------------------- */

/** 双线性插值取投影面内一点（u/v ∈ [0,1]） */
function quadPoint(p, u, v, out) {
  const [v0, v1, v2, v3] = p.vertices;
  const ax = lerp(v0.x, v1.x, u), ay = lerp(v0.y, v1.y, u);
  const bx = lerp(v3.x, v2.x, u), by = lerp(v3.y, v2.y, u);
  out.x = lerp(ax, bx, v);
  out.y = lerp(ay, by, v);
  return out;
}

/** 依据面法线计算原作同款光照亮度曲线 */
function faceLightness(p) {
  const nl = p.normalWorld.y * 0.5 + p.normalWorld.z * -0.5;
  return nl > 0 ? 0.1 : ((nl ** 32 - nl) / 2) * 0.9 + 0.1;
}

/** 亮度混合到 rgb 颜色（c = {r,g,b}，l: 0.1 暗 → 1 亮） */
function shadeRGB(c, l) {
  const other = l < 0.5 ? 0 : 255;
  const mix = l < 0.5 ? 1 - l * 2 : l * 2 - 1;
  const r = lerp(c.r, other, mix) | 0;
  const g = lerp(c.g, other, mix) | 0;
  const b = lerp(c.b, other, mix) | 0;
  return `rgb(${r},${g},${b})`;
}

/** hex → {r,g,b}（带缓存） */
const _hexCache = new Map();
function hex2rgb(hex) {
  let c = _hexCache.get(hex);
  if (!c) {
    const n = parseInt(hex.slice(1), 16);
    c = { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
    _hexCache.set(hex, c);
  }
  return c;
}

/* 面参数化方向约定（与 makeBrickModel 顶点顺序一致）：
 * front/back/top/bottom：u 沿长边（x），v 沿另一轴。
 * 砌纹行数按面尺寸决定，端面（left/right）为砖头截面（小面积，仅斑点）。 */

/** 面基础色（palette: {face,top,side}，按朝向取色） */
function faceColor(p, pal) {
  switch (p.kind) {
    case 'top': return pal.top;
    case 'bottom': return p.entity ? shadeHex(pal.side, -0.25) : pal.side;
    case 'left': case 'right': return pal.side;
    default: return pal.face;
  }
}
function shadeHex(hex, amt) {
  const c = hex2rgb(hex);
  const f = 1 + amt;
  const to2 = (n) => clamp(n | 0, 0, 255).toString(16).padStart(2, '0');
  return '#' + to2(c.r * f) + to2(c.g * f) + to2(c.b * f);
}

/** 每面种子随机（同面稳定） */
function faceRand(p) {
  let s = (p.seed | 0) + 7;
  return () => {
    s = (s * 16807 + 13) % 2147483647;
    return (s & 0x7fffffff) / 0x7fffffff;
  };
}

const _pt = { x: 0, y: 0 };
const _pt2 = { x: 0, y: 0 };

/**
 * 渲染单个多边形面（engine 的深度排序循环中逐面调用）
 * p: { vertices(已投影), kind, seed, entity, middle, strokeWidth, strokeColor }
 */
export function drawPolyFace(g, p) {
  const e = p.entity;
  const pal = e.palette;
  const verts = p.vertices;
  const fade = e.fadeAlpha != null ? e.fadeAlpha : 1;

  g.save();
  if (fade < 1) g.globalAlpha = Math.max(0, fade);

  /* --- ① 基底填充（法线光照 + 面朝向取色） --- */
  const baseHex = faceColor(p, pal);
  const lit = shadeRGB(hex2rgb(baseHex), faceLightness(p));
  g.beginPath();
  g.moveTo(verts[3].x, verts[3].y);
  for (let i = 0; i < 4; i++) g.lineTo(verts[i].x, verts[i].y);
  g.closePath();
  g.fillStyle = lit;
  g.fill();
  g.clip();     // 后续材质细节全部裁剪在面内

  const R = faceRand(p);
  const isCap = p.kind === 'left' || p.kind === 'right';
  const isBigFace = p.kind === 'front' || p.kind === 'back';

  /* --- ② 顶部受光渐变（体积感） --- */
  const gTop = g.createLinearGradient(0, Math.min(verts[0].y, verts[1].y, verts[2].y, verts[3].y),
                                      0, Math.max(verts[0].y, verts[1].y, verts[2].y, verts[3].y));
  gTop.addColorStop(0, 'rgba(255,240,210,0.22)');
  gTop.addColorStop(0.45, 'rgba(255,240,210,0)');
  gTop.addColorStop(1, 'rgba(20,8,4,0.22)');
  g.fillStyle = gTop;
  g.fillRect(-4000, -4000, 8000, 8000);

  /* --- ③ 砌纹（砂浆缝）：大面 2~3 行错缝，侧面 1 行，端面省略 --- */
  if (!isCap) {
    const rows = isBigFace ? 2 : 1;
    g.strokeStyle = pal.mortar;
    g.lineWidth = 2.4;
    g.globalAlpha = (fade < 1 ? fade : 1) * 0.85;
    for (let r = 1; r <= rows; r++) {
      const v = r / (rows + 1);
      g.beginPath();
      for (let i = 0; i <= 6; i++) {
        quadPoint(p, i / 6, v, _pt);
        i === 0 ? g.moveTo(_pt.x, _pt.y) : g.lineTo(_pt.x, _pt.y);
      }
      g.stroke();
    }
    /* 错缝竖线（每行错位） */
    g.lineWidth = 2;
    for (let r = 0; r <= rows; r++) {
      const v = r / (rows + 1);
      const uStart = r % 2 === 0 ? 0.33 : 0.66;
      g.beginPath();
      quadPoint(p, uStart, v, _pt);
      g.moveTo(_pt.x, _pt.y);
      quadPoint(p, uStart, v + 1 / (rows + 1), _pt2);
      g.lineTo(_pt2.x, _pt2.y);
      g.stroke();
    }
    g.globalAlpha = fade;
  }

  /* --- ④ 风化斑驳（暗斑 + 亮点，种子稳定） --- */
  const spots = 5;
  for (let i = 0; i < spots; i++) {
    const u = R(), v = R();
    quadPoint(p, u, v, _pt);
    const rr = 1.5 + R() * 4;
    g.fillStyle = `rgba(30,14,8,${(0.1 + R() * 0.14).toFixed(3)})`;
    g.beginPath();
    g.ellipse(_pt.x, _pt.y, rr * 1.6, rr, R() * TAU, 0, TAU);
    g.fill();
  }
  for (let i = 0; i < 3; i++) {
    const u = R(), v = R();
    quadPoint(p, u, v, _pt);
    g.fillStyle = `rgba(255,235,200,${(0.08 + R() * 0.1).toFixed(3)})`;
    g.beginPath();
    g.arc(_pt.x, _pt.y, 1 + R() * 2, 0, TAU);
    g.fill();
  }

  /* --- ⑤ 铁甲砖：钢带包边 + 铆钉（非端面） --- */
  if (e.iron && !isCap) {
    for (const v of [0.24, 0.76]) {
      g.beginPath();
      for (let i = 0; i <= 6; i++) {
        quadPoint(p, i / 6, v - 0.05, _pt);
        i === 0 ? g.moveTo(_pt.x, _pt.y) : g.lineTo(_pt.x, _pt.y);
      }
      for (let i = 6; i >= 0; i--) {
        quadPoint(p, i / 6, v + 0.05, _pt);
        g.lineTo(_pt.x, _pt.y);
      }
      g.closePath();
      const sg = g.createLinearGradient(0, quadPoint(p, 0, v - 0.05, _pt).y,
                                        0, quadPoint(p, 0, v + 0.05, _pt2).y);
      sg.addColorStop(0, '#b8c4d2');
      sg.addColorStop(0.5, '#6a7888');
      sg.addColorStop(1, '#46525e');
      g.fillStyle = sg;
      g.fill();
      g.strokeStyle = '#2c3640';
      g.lineWidth = 1;
      g.stroke();
      /* 铆钉 */
      quadPoint(p, 0.18, v, _pt);
      g.fillStyle = '#d8e2ea';
      g.beginPath(); g.arc(_pt.x, _pt.y, 2, 0, TAU); g.fill();
      quadPoint(p, 0.82, v, _pt);
      g.beginPath(); g.arc(_pt.x, _pt.y, 2, 0, TAU); g.fill();
    }
  }

  /* --- ⑥ 鎏金砖：内侧高光棱线 --- */
  if (e.gold) {
    g.strokeStyle = 'rgba(255,246,200,0.75)';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(verts[0].x, verts[0].y);
    for (let i = 1; i < 4; i++) g.lineTo(verts[i].x, verts[i].y);
    g.stroke();
  }

  g.restore();

  /* --- ⑦ 余血勾缝（对齐原作：health>1 时描边加粗，砂浆色） --- */
  if (p.strokeWidth > 0) {
    g.save();
    if (fade < 1) g.globalAlpha = Math.max(0, fade);
    g.beginPath();
    g.moveTo(verts[3].x, verts[3].y);
    for (let i = 0; i < 4; i++) g.lineTo(verts[i].x, verts[i].y);
    g.closePath();
    g.lineJoin = 'round';
    g.lineWidth = p.strokeWidth;
    g.strokeStyle = p.strokeColor;
    g.stroke();
    g.restore();
  }
}

/**
 * 碎片面渲染（简化材质：基底 + 顶光 + 深色底缘，性能优先）
 */
export function drawFragFace(g, p) {
  const e = p.entity;
  const verts = p.vertices;
  const fade = e.fadeAlpha != null ? e.fadeAlpha : 1;
  const baseHex = p.kind === 'top' ? e.palette.top : (p.kind === 'bottom' ? e.palette.side : e.palette.face);
  const lit = shadeRGB(hex2rgb(baseHex), faceLightness(p));

  g.save();
  if (fade < 1) g.globalAlpha = Math.max(0, fade);
  g.beginPath();
  g.moveTo(verts[3].x, verts[3].y);
  for (let i = 0; i < 4; i++) g.lineTo(verts[i].x, verts[i].y);
  g.closePath();
  g.fillStyle = lit;
  g.fill();
  g.strokeStyle = 'rgba(30,12,6,0.45)';
  g.lineWidth = 1;
  g.stroke();
  g.restore();
}
