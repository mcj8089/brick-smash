/**
 * ============================================================================
 * fx.js —— 2D 特效层
 * ----------------------------------------------------------------------------
 * 与原作对齐的 2D 特效体系（全部 screen-space，不参与 3D 投影）：
 *  · sparks      凿击火花（对齐原作 sparkBurst：球形迸射 + 空气阻力 + 重力）
 *  · crumbs      砖渣渣（碎裂时飞溅的细小砖屑，暖褐色系，带翻滚）
 *  · dusts       粉尘团（碎裂烟尘：软边圆团，膨胀 + 上飘 + 淡出）
 *  · shockwaves  命中冲击环（锤击落点的扩散光环）
 *  · trail       划痕拖尾（对齐原作 touchPoints 的能量拖尾绘制）
 * 全部对象走对象池，避免 GC 抖动。
 * ============================================================================
 */

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

/* ------------------------------- 火花 ------------------------------- */

const sparks = [];
const sparkPool = [];

/** 单颗火花（对齐原作 addSpark：半速偏移出生 + 寿命 200~300ms） */
function addSpark(x, y, xD, yD) {
  const s = sparkPool.pop() || {};
  s.x = x + xD * 0.5;
  s.y = y + yD * 0.5;
  s.xD = xD; s.yD = yD;
  s.life = rand(200, 300);
  s.maxLife = s.life;
  sparks.push(s);
  return s;
}

/** 球形火花迸射（对齐原作 sparkBurst：三次幂速度分布） */
export function sparkBurst(x, y, count, maxSpeed) {
  const angleInc = TAU / count;
  for (let i = 0; i < count; i++) {
    const angle = i * angleInc + angleInc * Math.random();
    const speed = (1 - Math.random() ** 3) * maxSpeed;
    addSpark(x, y, Math.sin(angle) * speed, Math.cos(angle) * speed);
  }
}

/* ------------------------------- 砖渣渣 ------------------------------- */

const crumbs = [];
const crumbPool = [];
/** 渣渣配色（暖褐砖屑 + 少量砂浆白） */
const CRUMB_COLORS = ['#a8563a', '#8f3a22', '#c4704a', '#d9c1a3', '#7a3a20', '#e07a52'];

/**
 * 砖渣渣迸溅：碎裂点向外抛洒小砖屑，带自旋与重力。
 * @param {number} x,y 爆点（scene 坐标）
 * @param {number} power 力度（随划速增强）
 * @param {string[]} colors 砖块主色系（渣渣继承砖色更真实）
 */
export function crumbBurst(x, y, power, colors) {
  const n = 10 + (Math.random() * 6) | 0;
  for (let i = 0; i < n; i++) {
    const c = crumbPool.pop() || {};
    const ang = rand(0, TAU);
    const spd = rand(0.25, 1) * power * 3.2;
    c.x = x + rand(-6, 6);
    c.y = y + rand(-6, 6);
    c.xD = Math.sin(ang) * spd + rand(-1, 1);
    c.yD = Math.cos(ang) * spd - rand(1, 3);       // 略向上抛
    c.size = rand(2, 5.5);
    c.rot = rand(0, TAU);
    c.rotD = rand(-0.25, 0.25);
    c.life = rand(450, 850);
    c.maxLife = c.life;
    c.color = (colors && colors.length && Math.random() < 0.75)
      ? pick(colors) : pick(CRUMB_COLORS);
    crumbs.push(c);
  }
}

/* ------------------------------- 粉尘团 ------------------------------- */

const dusts = [];
const dustPool = [];

/**
 * 碎裂粉尘：撞击点涌出的烟尘团（软边径向渐变，先胀后散）。
 * @param {number} x,y 爆点
 * @param {number} count 团数
 * @param {number} power 力度
 */
export function dustBurst(x, y, count, power) {
  for (let i = 0; i < count; i++) {
    const d = dustPool.pop() || {};
    d.x = x + rand(-14, 14);
    d.y = y + rand(-10, 10);
    d.xD = rand(-1.4, 1.4) * power;
    d.yD = rand(-1.8, -0.3) * power;                // 烟尘上飘
    d.r = rand(8, 18);
    d.grow = rand(0.14, 0.3);                        // 每帧膨胀
    d.life = d.maxLife = rand(500, 900);
    d.hue = Math.random() < 0.5 ? '232,200,160' : '190,160,128';
    dusts.push(d);
  }
}

/* ------------------------------- 冲击环 ------------------------------- */

const waves = [];
const wavePool = [];

/** 命中冲击环（锤击落点扩散光环，短暂 0.28s） */
export function shockwave(x, y, size) {
  const w = wavePool.pop() || {};
  w.x = x; w.y = y;
  w.r = size * 0.3;
  w.rMax = size * 1.9;
  w.life = w.maxLife = 280;
  waves.push(w);
}

/* ------------------------------- 更新与绘制 ------------------------------- */

/**
 * 特效模拟步进（dt 为 scene 时间 ms；simSpeed 与引擎一致，已含慢动作缩放）
 * 阻力/重力常数与原作 airDragSpark=0.1、gravity=0.3 对齐。
 */
export function updateFx(dt, simSpeed) {
  const drag = 1 - (0.1 * simSpeed);

  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i];
    s.life -= dt;
    if (s.life <= 0) { sparks.splice(i, 1); sparkPool.push(s); continue; }
    s.x += s.xD * simSpeed;
    s.y += s.yD * simSpeed;
    s.xD *= drag; s.yD *= drag;
    s.yD += 0.3 * simSpeed;
  }

  for (let i = crumbs.length - 1; i >= 0; i--) {
    const c = crumbs[i];
    c.life -= dt;
    if (c.life <= 0) { crumbs.splice(i, 1); crumbPool.push(c); continue; }
    c.x += c.xD * simSpeed;
    c.y += c.yD * simSpeed;
    c.xD *= drag; c.yD *= drag;
    c.yD += 0.3 * simSpeed;
    c.rot += c.rotD * simSpeed;
  }

  for (let i = dusts.length - 1; i >= 0; i--) {
    const d = dusts[i];
    d.life -= dt;
    if (d.life <= 0) { dusts.splice(i, 1); dustPool.push(d); continue; }
    d.x += d.xD * simSpeed;
    d.y += d.yD * simSpeed;
    d.xD *= drag; d.yD *= drag;
    d.yD -= 0.02 * simSpeed;                        // 烟尘持续上浮
    d.r += d.grow * simSpeed;
  }

  for (let i = waves.length - 1; i >= 0; i--) {
    const w = waves[i];
    w.life -= dt;
    if (w.life <= 0) { waves.splice(i, 1); wavePool.push(w); continue; }
    const t = 1 - w.life / w.maxLife;
    w.r = w.r + (w.rMax - w.r) * 0.22 * simSpeed;
    w.t = t;
  }
}

/**
 * 绘制全部特效（scene 坐标系，画布已平移至中心）
 * 顺序：粉尘（最底）→ 冲击环 → 砖渣 → 火花 → 拖尾（trail 单独导出绘制）
 */
export function drawFx(g) {
  /* 粉尘团 */
  for (const d of dusts) {
    const a = (d.life / d.maxLife) * 0.5;
    const gr = g.createRadialGradient(d.x, d.y, d.r * 0.15, d.x, d.y, d.r);
    gr.addColorStop(0, `rgba(${d.hue},${a})`);
    gr.addColorStop(1, `rgba(${d.hue},0)`);
    g.fillStyle = gr;
    g.beginPath();
    g.arc(d.x, d.y, d.r, 0, TAU);
    g.fill();
  }

  /* 冲击环 */
  for (const w of waves) {
    const a = (1 - w.t) * 0.85;
    g.strokeStyle = `rgba(255,214,140,${a.toFixed(3)})`;
    g.lineWidth = 3 + (1 - w.t) * 4;
    g.beginPath();
    g.arc(w.x, w.y, w.r, 0, TAU);
    g.stroke();
    g.strokeStyle = `rgba(255,240,200,${(a * 0.6).toFixed(3)})`;
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(w.x, w.y, w.r * 0.62, 0, TAU);
    g.stroke();
  }

  /* 砖渣渣（小翻滚四边碎屑，非圆形：随机四角微扰的多角碎屑造型） */
  for (const c of crumbs) {
    const a = Math.min(1, (c.life / c.maxLife) * 2.2);
    g.save();
    g.translate(c.x, c.y);
    g.rotate(c.rot);
    g.globalAlpha = a;
    g.fillStyle = c.color;
    const s = c.size;
    g.beginPath();
    g.moveTo(-s * 0.5, -s * 0.32);
    g.lineTo(s * 0.46, -s * 0.5);
    g.lineTo(s * 0.54, s * 0.38);
    g.lineTo(-s * 0.4, s * 0.5);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(255,235,200,0.35)';          // 顶光
    g.beginPath();
    g.moveTo(-s * 0.5, -s * 0.32);
    g.lineTo(s * 0.46, -s * 0.5);
    g.lineTo(s * 0.1, -s * 0.05);
    g.closePath();
    g.fill();
    g.restore();
  }
  g.globalAlpha = 1;

  /* 火花（对齐原作绘制：速度反方向短线，根号曲线收缩） */
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(255,214,150,0.92)';
  g.lineWidth = 2.2;
  g.beginPath();
  for (const s of sparks) {
    g.moveTo(s.x, s.y);
    const scale = (s.life / s.maxLife) ** 0.5 * 1.5;
    g.lineTo(s.x - s.xD * scale, s.y - s.yD * scale);
  }
  g.stroke();
}
