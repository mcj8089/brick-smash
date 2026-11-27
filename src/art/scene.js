/**
 * ============================================================================
 * scene.js —— 拆迁工地场景（背景层）
 * ----------------------------------------------------------------------------
 * 黄昏拆迁工地：渐变暮空 + 暖阳光柱 + 远景塔吊剪影 + 脚手架 + 满屏旧砖墙
 * （砖墙即原作 shadow backboard 的承影面）+ 底部瓦砾堆。
 * 静态层预渲染到离屏画布（resize 重建），动态层（浮尘光斑 / 塔吊警示灯 /
 * 光柱微闪）逐帧绘制，保证细节丰富且性能可控。
 * 全部造型为分层设计化绘制（噪点砖面 / 错缝砌筑 / 木纹钢构材质），禁止几何拼凑。
 * ============================================================================
 */
import { GAME_CONFIG } from '../../config/game.config.js';

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => (rand(a, b + 1)) | 0;

let staticCv = null;      // 静态层缓存
let motes = [];           // 浮尘光斑
let lastW = 0, lastH = 0;

/* 伪随机（保证同尺寸重建时砖墙纹理稳定，不闪变） */
function seededRand(seed) {
  let s = seed;
  return () => {
    s = (s * 16807 + 11) % 2147483647;
    return (s & 0x7fffffff) / 0x7fffffff;
  };
}

/**
 * 绘制静态背景层（离屏缓存）
 * @param {number} w,h scene 逻辑尺寸（viewScale 后）
 */
function buildStatic(w, h) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  const R = seededRand(20261102);
  const th = GAME_CONFIG.theme;

  /* ---------------- ① 暮空渐变 + 暖阳 ---------------- */
  const sky = g.createLinearGradient(0, 0, 0, h);
  for (const [c, p] of th.sky) sky.addColorStop(p, c);
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);

  /* 落日光晕（径向多层，暖橙主导） */
  const sunX = w * 0.72, sunY = h * 0.3;
  const halo = g.createRadialGradient(sunX, sunY, 10, sunX, sunY, h * 0.52);
  halo.addColorStop(0, 'rgba(255,206,120,0.85)');
  halo.addColorStop(0.3, 'rgba(255,160,80,0.34)');
  halo.addColorStop(1, 'rgba(255,130,70,0)');
  g.fillStyle = halo;
  g.fillRect(0, 0, w, h);
  /* 日轮（暖橙黄 + 边缘柔光，落日质感） */
  const sunG = g.createRadialGradient(sunX, sunY, 2, sunX, sunY, h * 0.05);
  sunG.addColorStop(0, '#fff6d8');
  sunG.addColorStop(0.55, '#ffdc8e');
  sunG.addColorStop(1, 'rgba(255,178,92,0)');
  g.fillStyle = sunG;
  g.beginPath();
  g.arc(sunX, sunY, h * 0.05, 0, TAU);
  g.fill();

  /* ---------------- ② 远景城市剪影（两层，暖雾纵深） ---------------- */
  const drawSkyline = (baseY, col, maxH, seedOff) => {
    const r2 = seededRand(991 + seedOff);
    g.fillStyle = col;
    let x = -40;
    while (x < w + 40) {
      const bw = 40 + r2() * 90;
      const bh = maxH * (0.3 + r2() * 0.7);
      g.fillRect(x, baseY - bh, bw, bh + 20);
      /* 楼顶水塔/烟囱随机点缀 */
      if (r2() > 0.72) {
        g.fillRect(x + bw * 0.3, baseY - bh - 14, 10, 16);
      }
      x += bw + 6 + r2() * 30;
    }
  };
  /* 剪影基线落在墙头之上（墙头线 = h*0.52），保证天空区域完整可见 */
  drawSkyline(h * 0.46, 'rgba(96,66,92,0.45)', h * 0.13, 1);
  drawSkyline(h * 0.51, 'rgba(64,44,66,0.68)', h * 0.16, 7);

  /* ---------------- ③ 塔吊剪影（左侧，钢构桁架，基座立在墙头） ---------------- */
  drawCrane(g, w * 0.16, h * 0.53, h * 0.42);

  /* ---------------- ④ 工地砖墙（下半屏承影背板，上半留出暮空） ---------------- */
  drawBrickWall(g, w, h, R);

  /* ---------------- ⑤ 脚手架（两侧立柱 + 横杆 + 护网） ---------------- */
  drawScaffold(g, w, h);

  /* ---------------- ⑥ 底部瓦砾堆 ---------------- */
  drawRubble(g, w, h, R);

  staticCv = cv;
  lastW = w; lastH = h;
}

/** 塔吊：格构式桁架臂 + 配重 + 吊钩钢缆（cx/baseY 为基座位置，height 为塔身高） */
function drawCrane(g, cx, baseY, height) {
  g.save();
  g.translate(cx, baseY);
  const steel = 'rgba(30,24,36,0.85)';
  g.strokeStyle = steel;
  g.fillStyle = steel;
  g.lineWidth = 5;

  /* 塔身（锥形桁架柱） */
  const topY = -height, botW = 34, topW = 20;
  g.beginPath();
  g.moveTo(-botW / 2, 0); g.lineTo(-topW / 2, topY);
  g.moveTo(botW / 2, 0); g.lineTo(topW / 2, topY);
  g.stroke();
  /* 横撑 + 斜撑 */
  const segs = 9;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const y = -height * t;
    const halfW = (botW + (topW - botW) * t) / 2;
    g.beginPath();
    g.moveTo(-halfW, y); g.lineTo(halfW, y);
    g.stroke();
    if (i < segs) {
      const t2 = (i + 1) / segs;
      const halfW2 = (botW + (topW - botW) * t2) / 2;
      const y2 = -height * t2;
      g.beginPath();
      g.moveTo(-halfW, y); g.lineTo(halfW2, y2);
      g.stroke();
    }
  }

  /* 吊臂（水平桁架，右长左短） */
  const armY = topY, armL = 260, armR = 70;
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(-armR, armY); g.lineTo(armL, armY);
  g.moveTo(-armR, armY + 22); g.lineTo(armL, armY + 22);
  g.stroke();
  for (let x = -armR; x < armL; x += 26) {
    g.beginPath();
    g.moveTo(x, armY); g.lineTo(x + 13, armY + 22);
    g.lineTo(x + 26, armY);
    g.stroke();
  }
  /* 驾驶室 + 配重块 */
  g.fillRect(-armR - 26, armY + 2, 26, 30);
  g.fillRect(armL - 8, armY - 4, 34, 30);

  /* 吊钩钢缆 + 钩头 */
  const hookX = armL * 0.62;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(hookX, armY + 22); g.lineTo(hookX, armY + 130);
  g.stroke();
  g.lineWidth = 4;
  g.beginPath();
  g.arc(hookX, armY + 140, 9, -0.4, Math.PI * 1.2);
  g.stroke();
  /* 吊着的钢梁剪影 */
  g.fillRect(hookX - 40, armY + 148, 80, 12);

  /* 塔尖警示灯 */
  g.fillStyle = 'rgba(255,80,60,0.9)';
  g.beginPath();
  g.arc(0, topY - 8, 5, 0, TAU);
  g.fill();
  g.restore();
}

/** 工地砖墙：只铺下半屏（上半留暮空），错缝砌筑 + 噪点风化 + 墙头压顶条 */
function drawBrickWall(g, w, h, R) {
  const wallTop = h * 0.52;                      // 墙头线（天空/剪影在其上）
  /* 墙体基底（暖褐渐变，上暗下亮模拟地面反光） */
  const base = g.createLinearGradient(0, wallTop, 0, h);
  base.addColorStop(0, '#54402f');
  base.addColorStop(0.45, '#6e503a');
  base.addColorStop(1, '#84624a');
  g.fillStyle = base;
  g.fillRect(0, wallTop, w, h - wallTop);

  /* 砖块错缝铺设 */
  const bw = 74, bh = 30, gap = 5;
  let row = 0;
  for (let y = wallTop - bh; y < h; y += bh + gap, row++) {
    const off = (row % 2) * (bw / 2);
    for (let x = -bw + off; x < w + bw; x += bw + gap) {
      /* 每块砖随机色阶（土褐系）+ 偶发深/浅跳色 */
      const tone = R();
      let fill;
      if (tone > 0.92) fill = `rgb(${118 + R() * 22 | 0},${88 + R() * 18 | 0},${62 + R() * 14 | 0})`;
      else if (tone < 0.08) fill = `rgb(${72 + R() * 12 | 0},${54 + R() * 10 | 0},${40 + R() * 8 | 0})`;
      else fill = `rgb(${96 + R() * 26 | 0},${70 + R() * 18 | 0},${50 + R() * 14 | 0})`;
      /* 裁掉墙头线以上的砖（只留墙内部分） */
      const cy = Math.max(y, wallTop);
      const ch = y + bh - cy;
      if (ch <= 0) continue;
      g.fillStyle = fill;
      g.beginPath();
      g.rect(x, cy, bw, ch);
      g.fill();

      /* 砖面风化斑驳（3~5 个暗斑） */
      const spots = 2 + (R() * 3 | 0);
      for (let i = 0; i < spots; i++) {
        g.fillStyle = `rgba(28,16,10,${0.07 + R() * 0.1})`;
        g.beginPath();
        g.ellipse(x + R() * bw, cy + R() * ch, 3 + R() * 9, 2 + R() * 5, R() * 3, 0, TAU);
        g.fill();
      }
      /* 砖顶棱受光 */
      g.fillStyle = 'rgba(240,200,150,0.13)';
      g.fillRect(x, cy, bw, 2.5);
    }
  }

  /* 墙头压顶条（混凝土帽石：亮面 + 阴影缝，与天空分界） */
  const cap = g.createLinearGradient(0, wallTop - 14, 0, wallTop + 8);
  cap.addColorStop(0, '#a8906e');
  cap.addColorStop(0.5, '#8a7256');
  cap.addColorStop(1, '#54402f');
  g.fillStyle = cap;
  g.fillRect(0, wallTop - 14, w, 20);
  g.fillStyle = 'rgba(255,236,200,0.3)';         // 帽石顶棱受夕阳光
  g.fillRect(0, wallTop - 14, w, 3);
  g.fillStyle = 'rgba(20,12,8,0.45)';            // 帽石下阴影缝
  g.fillRect(0, wallTop + 4, w, 4);

  /* 砂浆缝整体罩色（轻微统一调子，不再全屏压暗） */
  g.fillStyle = 'rgba(30,20,14,0.22)';
  g.fillRect(0, wallTop, w, h - wallTop);
  /* 墙面纵深渐暗（底部微暗，聚焦中区） */
  const vig = g.createLinearGradient(0, wallTop, 0, h);
  vig.addColorStop(0, 'rgba(14,8,4,0.12)');
  vig.addColorStop(0.5, 'rgba(14,8,4,0)');
  vig.addColorStop(1, 'rgba(14,8,4,0.3)');
  g.fillStyle = vig;
  g.fillRect(0, wallTop, w, h - wallTop);
}

/** 脚手架：两侧钢立柱 + 斜撑 + 顶部横梁 + 悬挂安全网 */
function drawScaffold(g, w, h) {
  const drawSide = (x, dir) => {
    g.save();
    g.translate(x, 0);
    /* 立柱（钢质渐变） */
    const grad = g.createLinearGradient(-9, 0, 9, 0);
    grad.addColorStop(0, '#9aa8b8');
    grad.addColorStop(0.45, '#5a6878');
    grad.addColorStop(1, '#36424e');
    g.fillStyle = grad;
    g.fillRect(-9, -20, 18, h + 40);
    /* 铆钉节点 */
    for (let y = 30; y < h; y += 110) {
      g.fillStyle = '#2a343e';
      g.beginPath(); g.arc(0, y, 5.5, 0, TAU); g.fill();
      g.fillStyle = 'rgba(220,230,240,0.5)';
      g.beginPath(); g.arc(-1.6, y - 1.6, 1.8, 0, TAU); g.fill();
    }
    /* 斜撑 */
    g.strokeStyle = 'rgba(70,84,96,0.85)';
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(0, h * 0.22); g.lineTo(dir * 66, h * 0.4);
    g.moveTo(0, h * 0.58); g.lineTo(dir * 66, h * 0.76);
    g.stroke();
    /* 悬挂安全网（菱形网眼 + 垂坠） */
    g.strokeStyle = 'rgba(220,180,110,0.28)';
    g.lineWidth = 1.6;
    const nx = dir * 30, nw = 54;
    for (let y = 40; y < h * 0.9; y += 22) {
      g.beginPath();
      g.moveTo(nx, y);
      g.quadraticCurveTo(nx + dir * nw * 0.5, y + 14, nx + dir * nw, y + (y % 44 < 22 ? 4 : -2));
      g.stroke();
    }
    g.restore();
  };
  drawSide(w * 0.035, 1);
  drawSide(w * 0.965, -1);

  /* 顶部木横梁（承重梁，木纹） */
  const beam = g.createLinearGradient(0, 0, 0, 30);
  beam.addColorStop(0, '#8a5a30');
  beam.addColorStop(0.5, '#6a4222');
  beam.addColorStop(1, '#4a2c16');
  g.fillStyle = beam;
  g.fillRect(-10, -12, w + 20, 34);
  g.strokeStyle = 'rgba(30,18,8,0.4)';
  g.lineWidth = 1.4;
  for (let x = 14; x < w; x += 46) {           // 木纹纹路
    g.beginPath();
    g.moveTo(x, -6);
    g.bezierCurveTo(x + 12, 2, x - 8, 12, x + 6, 20);
    g.stroke();
  }
  g.fillStyle = 'rgba(255,220,170,0.14)';      // 梁顶受光
  g.fillRect(-10, -12, w + 20, 4);
}

/** 底部瓦砾堆：碎砖石块堆叠 + 灰尘堆积 */
function drawRubble(g, w, h, R) {
  const baseY = h + 26;                          // 略越界（底部出血）
  g.save();
  /* 后层石块剪影 */
  g.fillStyle = 'rgba(40,30,22,0.9)';
  g.beginPath();
  g.moveTo(0, baseY);
  for (let x = 0; x <= w; x += 60) {
    g.quadraticCurveTo(x + 30, baseY - 18 - R() * 26, x + 60, baseY - 4 - R() * 8);
  }
  g.lineTo(w, baseY + 40); g.lineTo(0, baseY + 40);
  g.closePath();
  g.fill();
  /* 前层碎砖（带受光面） */
  for (let i = 0; i < (w / 44) | 0; i++) {
    const x = R() * w, y = baseY - 8 - R() * 20;
    const s = 10 + R() * 22;
    g.fillStyle = `rgb(${96 + R() * 40 | 0},${64 + R() * 26 | 0},${42 + R() * 18 | 0})`;
    g.beginPath();
    g.moveTo(x - s, y);
    g.lineTo(x - s * 0.2, y - s * 0.55);
    g.lineTo(x + s * 0.8, y - s * 0.3);
    g.lineTo(x + s, y + s * 0.4);
    g.lineTo(x - s * 0.3, y + s * 0.5);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(240,200,150,0.16)';
    g.beginPath();
    g.moveTo(x - s * 0.2, y - s * 0.55);
    g.lineTo(x + s * 0.8, y - s * 0.3);
    g.lineTo(x + s * 0.1, y - s * 0.02);
    g.closePath();
    g.fill();
  }
  g.restore();
}

/** 初始化浮尘光斑（缓慢漂浮，营造空气感） */
function initMotes(w, h) {
  motes = [];
  for (let i = 0; i < 26; i++) {
    motes.push({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 1.2 + Math.random() * 2.6,
      xD: (Math.random() - 0.5) * 8,
      yD: (Math.random() - 0.5) * 6,
      ph: Math.random() * TAU,
    });
  }
}

/**
 * 绘制背景（主画布调用；自动按尺寸重建静态层）
 * @param {CanvasRenderingContext2D} g 已平移至中心的 scene 坐标
 * @param {number} w,h scene 尺寸
 * @param {number} time 游戏累计时间（ms，驱动动态层）
 */
export function drawScene(g, w, h, time) {
  if (!staticCv || lastW !== w || lastH !== h) {
    buildStatic(w, h);
    initMotes(w, h);
  }
  /* 静态层（scene 坐标以中心为原点，静态层按左上角对齐绘制） */
  g.drawImage(staticCv, -w / 2, -h / 2);

  /* 暖阳光柱（体积光，呼吸微闪） */
  const pulse = 0.5 + Math.sin(time * 0.0006) * 0.08;
  g.save();
  g.globalCompositeOperation = 'lighter';
  const beam = g.createLinearGradient(w * 0.2, -h * 0.4, w * 0.02, h * 0.6);
  beam.addColorStop(0, `rgba(255,214,150,${(0.1 * pulse).toFixed(3)})`);
  beam.addColorStop(1, 'rgba(255,214,150,0)');
  g.fillStyle = beam;
  g.beginPath();
  g.moveTo(-w * 0.1, -h * 0.5);
  g.lineTo(w * 0.34, -h * 0.5);
  g.lineTo(w * 0.05, h * 0.55);
  g.lineTo(-w * 0.28, h * 0.55);
  g.closePath();
  g.fill();
  g.restore();

  /* 塔吊警示灯呼吸（塔顶位置与 drawCrane 的基座/塔高换算一致） */
  const blink = (Math.sin(time * 0.004) + 1) / 2;
  g.fillStyle = `rgba(255,70,50,${(0.25 + blink * 0.6).toFixed(3)})`;
  g.beginPath();
  g.arc(w * 0.16 - w / 2, h * 0.11 - 8 - h / 2, 5.5, 0, TAU);
  g.fill();

  /* 浮尘光斑 */
  g.fillStyle = 'rgba(255,228,180,0.5)';
  for (const m of motes) {
    m.x += m.xD * 0.016; m.y += m.yD * 0.016;
    if (m.x < 0) m.x += w; if (m.x > w) m.x -= w;
    if (m.y < 0) m.y += h; if (m.y > h) m.y -= h;
    const tw = 0.35 + ((Math.sin(time * 0.002 + m.ph) + 1) / 2) * 0.5;
    g.globalAlpha = tw * 0.6;
    g.beginPath();
    g.arc(m.x - w / 2, m.y - h / 2, m.r, 0, TAU);
    g.fill();
  }
  g.globalAlpha = 1;
}
