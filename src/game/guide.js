/**
 * ============================================================================
 * guide.js —— 新手引导（分步教学 + 实时演示动画）
 * ----------------------------------------------------------------------------
 * 首次进入对局时播放（存档 tutorialSeen 控制）。三步教学：
 *  ① 划动砸砖：大锤横扫演示砖 → 砖块碎裂 + 渣渣飞溅（循环演示）
 *  ② 鎏金砖：金砖发光 → 时间涟漪慢动作（循环演示）
 *  ③ 铁甲砖：三连敲击 → 勾缝剥落 + x3 血量指示（循环演示）
 * 全部演示为设计化完整造型（渐变材质 + 粒子），禁止几何占位/文字闪烁。
 * 点击任意处进入下一步，播完自动开始对局。
 * ============================================================================
 */
import { t, getLang } from '../../config/locales.js';
import { Audio2 } from '../core/audio.js';
import { roundRect, toonText, posterText, fillRR, vGrad, ease, starPath } from '../art/util.js';

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);

class Guide {
  /**
   * @param {Array} steps config/levels.js GUIDE_STEPS
   * @param {function} onDone 播完回调
   */
  constructor(steps, onDone) {
    this.steps = steps;
    this.onDone = onDone;
    this.idx = 0;
    this.t = 0;            // 当前步内时间（ms）
    this.stepT = 0;        // 当前步已停留时间
    this.active = false;
    this._debounce = 0;    // 防连点跳步
  }

  begin() {
    this.active = true;
    this.idx = 0;
    this.t = 0;
    this.stepT = 0;
    this._debounce = 400;
  }

  tap() {
    if (!this.active || this._debounce > 0) return;
    Audio2.play('click');
    this._next();
  }

  _next() {
    this.idx++;
    this.t = 0;
    this.stepT = 0;
    this._debounce = 400;
    if (this.idx >= this.steps.length) {
      this.active = false;
      this.onDone && this.onDone();
    }
  }

  update(dtMs) {
    if (!this.active) return;
    this.t += dtMs;
    this.stepT += dtMs;
    this._debounce = Math.max(0, this._debounce - dtMs);
    const step = this.steps[this.idx];
    if (step && this.stepT >= step.holdMs) this._next();   // 自动播放
  }

  draw(g, w, h) {
    const step = this.steps[this.idx];
    if (!step) return;
    const cx = 0, cy = 0;

    /* ---- 底层压暗（径向聚光） ---- */
    g.save();
    g.fillStyle = 'rgba(14,8,4,0.55)';
    g.fillRect(-w / 2, -h / 2, w, h);
    const spot = g.createRadialGradient(cx, cy, 40, cx, cy, Math.min(w, h) * 0.5);
    spot.addColorStop(0, 'rgba(255,220,160,0.14)');
    spot.addColorStop(1, 'rgba(255,220,160,0)');
    g.fillStyle = spot;
    g.fillRect(-w / 2, -h / 2, w, h);

    /* ---- 演示区（造型随步骤切换，整体放大突出主视觉） ---- */
    const demo = DEMOS[step.demo];
    if (demo) {
      g.save();
      g.scale(1.45, 1.45);
      demo(g, this.t);
      g.restore();
    }

    /* ---- 提示横匾 ---- */
    /* 文案取 levels.js GUIDE_STEPS 自带的双语字段（textEn/textZh），按当前语言渲染 */
    const text = getLang() === 'zh' ? step.textZh : step.textEn;
    const size = Math.min(34, w * 0.045);
    const bw = Math.min(w * 0.86, text.length * size * 0.72 + 100);
    const by = h * 0.3;
    const pop = ease.outBack(Math.min(1, this.t / 300));
    g.save();
    g.translate(0, by);
    g.scale(pop, pop);
    const grad = vGrad(g, 0, -size, size, '#8a5a30', '#54331a');
    fillRR(g, -bw / 2, -size * 1.05, bw, size * 2.1, 14, grad);
    g.strokeStyle = '#3a2210'; g.lineWidth = 4;
    roundRect(g, -bw / 2, -size * 1.05, bw, size * 2.1, 14); g.stroke();
    posterText(g, text, 0, size * 0.4, size, '#ffe8b0', '#3a1e08', 'rgba(20,10,4,0.55)');
    g.restore();

    /* ---- 步骤圆点（进度指示） ---- */
    const dotY = h * 0.3 + size * 2.1 + 34;
    for (let i = 0; i < this.steps.length; i++) {
      const dx = (i - (this.steps.length - 1) / 2) * 34;
      g.beginPath();
      g.arc(dx, dotY, i === this.idx ? 9 : 6, 0, TAU);
      g.fillStyle = i === this.idx ? '#ffd25a' : 'rgba(255,220,160,0.35)';
      g.fill();
      if (i === this.idx) {
        g.strokeStyle = 'rgba(255,220,160,0.6)'; g.lineWidth = 2.4;
        g.beginPath(); g.arc(dx, dotY, 13, 0, TAU); g.stroke();
      }
    }

    /* ---- 继续提示 ---- */
    g.font = '700 16px "Comic Sans MS","Microsoft YaHei",sans-serif';
    g.textAlign = 'center';
    const tipAlpha = 0.45 + ((Math.sin(this.t * 0.005) + 1) / 2) * 0.5;
    g.fillStyle = `rgba(255,232,190,${tipAlpha.toFixed(3)})`;
    g.fillText(t('splashTapToStart'), 0, dotY + 44);

    g.restore();
  }
}

/* ================================ 演示动画 ================================ */

/** 演示砖块绘制（带材质的迷你砖：基底渐变 + 砌纹 + 高光） */
function demoBrick(g, x, y, w, h, colors, rot = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  /* 侧面厚度（伪 3D） */
  g.fillStyle = colors.side;
  g.beginPath();
  g.moveTo(-w / 2, h / 2);
  g.lineTo(w / 2, h / 2);
  g.lineTo(w / 2 + 8, h / 2 + 8);
  g.lineTo(-w / 2 + 4, h / 2 + 9);
  g.closePath();
  g.fill();
  /* 正面 */
  const grad = g.createLinearGradient(0, -h / 2, 0, h / 2);
  grad.addColorStop(0, colors.top);
  grad.addColorStop(0.5, colors.face);
  grad.addColorStop(1, colors.side);
  fillRR(g, -w / 2, -h / 2, w, h, 5, grad);
  g.strokeStyle = 'rgba(50,20,8,0.7)';
  g.lineWidth = 2.4;
  roundRect(g, -w / 2, -h / 2, w, h, 5);
  g.stroke();
  /* 砌纹 */
  g.strokeStyle = colors.mortar;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(-w / 2 + 3, 0); g.lineTo(w / 2 - 3, 0);
  g.stroke();
  g.beginPath();
  g.moveTo(0, -h / 2 + 3); g.lineTo(0, 0);
  g.moveTo(w * 0.18, 0); g.lineTo(w * 0.18, h / 2 - 3);
  g.stroke();
  /* 顶光 */
  g.fillStyle = 'rgba(255,240,210,0.3)';
  fillRR(g, -w / 2 + 3, -h / 2 + 3, w - 6, h * 0.3, 4, 'rgba(255,240,210,0.3)');
  g.restore();
}

/** 迷你大锤（与 hammer.js 同款锻打设计：外扩打击面 + 颈箍 + 楔顶 + 铆接颊板） */
function demoHammer(g, x, y, ang, s = 1) {
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  g.scale(s, s);
  /* 柄（微锥形木柄 + 木纹） */
  const hg = g.createLinearGradient(-7, 0, 8, 0);
  hg.addColorStop(0, '#8a5a2e'); hg.addColorStop(0.45, '#b5824a'); hg.addColorStop(0.62, '#c99a5e'); hg.addColorStop(1, '#6e4420');
  g.beginPath();
  g.moveTo(-6.5, 0);
  g.bezierCurveTo(-7.5, -26, -7, -50, -6, -68);
  g.lineTo(6, -68);
  g.bezierCurveTo(7.4, -48, 7.8, -24, 7, 0);
  g.closePath();
  g.fillStyle = hg;
  g.fill();
  g.strokeStyle = '#4a2c12'; g.lineWidth = 1.8; g.stroke();
  g.save();
  g.clip();
  g.strokeStyle = 'rgba(74,44,18,0.4)'; g.lineWidth = 1.1;
  for (let i = 0; i < 3; i++) {
    g.beginPath();
    g.moveTo(-4 + i * 3.6, -4);
    g.bezierCurveTo(-3 + i * 3.6, -26, -5 + i * 3.6, -48, -4 + i * 3.6, -66);
    g.stroke();
  }
  g.restore();
  /* 皮革缠带握把 */
  g.save();
  g.beginPath();
  g.moveTo(-7.2, 0); g.lineTo(-6.6, -26); g.lineTo(7.4, -26); g.lineTo(7.6, 0);
  g.closePath();
  g.clip();
  const gg = g.createLinearGradient(-8, 0, 9, 0);
  gg.addColorStop(0, '#5e3218'); gg.addColorStop(0.45, '#8a4e26'); gg.addColorStop(1, '#4a2410');
  g.fillStyle = gg;
  g.fillRect(-9, -28, 20, 30);
  g.strokeStyle = 'rgba(34,16,6,0.75)'; g.lineWidth = 2.2;
  for (let yy = -4; yy > -26; yy -= 5.6) {
    g.beginPath(); g.moveTo(-9, yy); g.lineTo(9, yy - 3.2); g.stroke();
  }
  g.restore();

  /* ---- 锤头（锻钢：外扩打击面轮廓，非圆角方块） ---- */
  g.translate(0, -76);
  /* 颈部连接箍 */
  g.fillStyle = '#5a6878';
  g.fillRect(-7, 6, 14, 7);
  g.fillStyle = 'rgba(255,255,255,0.25)';
  g.fillRect(-7, 6, 14, 2);
  /* 主体：左打击面外扩的锻打轮廓 */
  const hg2 = g.createLinearGradient(-26, -20, 22, 18);
  hg2.addColorStop(0, '#c4ced8'); hg2.addColorStop(0.4, '#8a98a8'); hg2.addColorStop(0.75, '#5a6878'); hg2.addColorStop(1, '#3c4854');
  g.beginPath();
  g.moveTo(-26, -13);
  g.quadraticCurveTo(-29, 0, -26, 12);
  g.quadraticCurveTo(-14, 18, 0, 18);
  g.quadraticCurveTo(16, 18, 22, 10);
  g.quadraticCurveTo(25, 0, 22, -10);
  g.quadraticCurveTo(16, -18, 0, -18);
  g.quadraticCurveTo(-14, -18, -26, -13);
  g.closePath();
  g.fillStyle = hg2;
  g.fill();
  g.strokeStyle = '#2c3640'; g.lineWidth = 2; g.stroke();
  /* 锻打棱面高光 */
  g.save();
  g.clip();
  const facet = g.createLinearGradient(-24, -18, 8, 4);
  facet.addColorStop(0, 'rgba(235,244,252,0.55)');
  facet.addColorStop(0.6, 'rgba(235,244,252,0.08)');
  facet.addColorStop(1, 'rgba(235,244,252,0)');
  g.fillStyle = facet;
  g.beginPath();
  g.moveTo(-24, -15); g.lineTo(20, -15); g.lineTo(4, 2); g.lineTo(-20, 0);
  g.closePath(); g.fill();
  g.restore();
  /* 颊板铆接缝 + 铆钉 */
  g.strokeStyle = '#39434e'; g.lineWidth = 1.6;
  for (const rx of [-10, 9]) {
    g.beginPath(); g.moveTo(rx, -15); g.lineTo(rx, 15); g.stroke();
    for (const ry of [-8, 0, 8]) {
      g.fillStyle = '#d8e2ea';
      g.beginPath(); g.arc(rx, ry, 1.7, 0, TAU); g.fill();
    }
  }
  /* 楔顶 */
  g.beginPath();
  g.moveTo(-9, -18); g.lineTo(9, -18); g.lineTo(6, -24); g.lineTo(-6, -24);
  g.closePath();
  const wg = g.createLinearGradient(0, -24, 0, -18);
  wg.addColorStop(0, '#a8b4c0'); wg.addColorStop(1, '#5a6878');
  g.fillStyle = wg;
  g.fill();
  g.strokeStyle = '#2c3640'; g.lineWidth = 1.2; g.stroke();
  g.restore();
}

/** 演示粒子池（碎渣，步骤 ① 用） */
const _demoCrumbs = [];

/** ① 划动砸砖：大锤往复横扫，砖块周期碎裂 + 渣渣飞溅 */
function demoSwipe(g, t) {
  const period = 1900;
  const p = (t % period) / period;

  /* 摆锤轨迹：0~0.45 举起后挥下，0.45 命中，0.45~1 回位 */
  const swingT = Math.min(1, p / 0.45);
  const ang = -0.9 + ease.inQuad(swingT) * 1.6;
  const hitNow = p >= 0.42 && p < 0.52;
  const brickGone = p >= 0.45;

  /* 命中闪光 */
  if (hitNow) {
    const fa = 1 - (p - 0.42) / 0.1;
    g.save();
    g.globalAlpha = fa * 0.85;
    const fg = g.createRadialGradient(0, -6, 4, 0, -6, 90);
    fg.addColorStop(0, 'rgba(255,240,190,0.9)');
    fg.addColorStop(1, 'rgba(255,200,110,0)');
    g.fillStyle = fg;
    g.beginPath(); g.arc(0, -6, 90, 0, TAU); g.fill();
    /* 冲击环 */
    g.strokeStyle = `rgba(255,224,160,${(fa * 0.8).toFixed(2)})`;
    g.lineWidth = 4;
    g.beginPath(); g.arc(0, -6, 20 + (1 - fa) * 66, 0, TAU); g.stroke();
    g.restore();
  }

  /* 砖块（命中后消失，换碎渣） */
  if (!brickGone) {
    demoBrick(g, 0, 0, 130, 52, { face: '#c4593a', top: '#e07a52', side: '#8f3a22', mortar: '#d9c1a3' });
  } else {
    /* 命中瞬间补充渣渣 */
    if (_demoCrumbs.length < 26 && p < 0.5) {
      for (let i = 0; i < 3; i++) {
        _demoCrumbs.push({
          x: rand(-50, 50), y: rand(-22, 12),
          xD: rand(-3.4, 3.4), yD: rand(-5, -0.5),
          rot: rand(0, TAU), rotD: rand(-0.3, 0.3),
          s: rand(4, 9), life: 1,
        });
      }
    }
    g.save();
    for (const c of _demoCrumbs) {
      g.save();
      g.translate(c.x, c.y);
      g.rotate(c.rot);
      g.globalAlpha = Math.max(0, c.life);
      g.fillStyle = '#c4593a';
      g.beginPath();
      g.moveTo(-c.s * 0.5, -c.s * 0.3);
      g.lineTo(c.s * 0.48, -c.s * 0.5);
      g.lineTo(c.s * 0.55, c.s * 0.35);
      g.lineTo(-c.s * 0.4, c.s * 0.5);
      g.closePath();
      g.fill();
      g.fillStyle = 'rgba(255,235,200,0.4)';
      g.beginPath();
      g.moveTo(-c.s * 0.5, -c.s * 0.3);
      g.lineTo(c.s * 0.48, -c.s * 0.5);
      g.lineTo(0, -c.s * 0.05);
      g.closePath();
      g.fill();
      g.restore();
    }
    g.restore();
  }

  /* 渣渣物理 */
  for (let i = _demoCrumbs.length - 1; i >= 0; i--) {
    const c = _demoCrumbs[i];
    c.x += c.xD; c.y += c.yD;
    c.yD += 0.22; c.rot += c.rotD;
    c.life -= 0.016;
    if (c.life <= 0) _demoCrumbs.splice(i, 1);
  }
  if (p < 0.05) _demoCrumbs.length = 0;

  /* 大锤（悬于砖上方挥动） */
  demoHammer(g, 96, -26, ang - Math.PI / 2 + 2.2, 1.15);

  /* 划动箭头轨迹（能量拖尾弧线，指示"快速划过"） */
  if (p < 0.5) {
    const tp = ease.outQuad(Math.min(1, p / 0.42));
    g.save();
    g.strokeStyle = `rgba(255,214,140,${(0.7 - tp * 0.5).toFixed(2)})`;
    g.lineWidth = 7;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(150 - tp * 260, -76 + tp * 30);
    g.quadraticCurveTo(60 - tp * 160, -100 + tp * 20, 10 - tp * 60, -60);
    g.stroke();
    /* 箭头头部 */
    const hx = 10 - tp * 60, hy = -60;
    g.fillStyle = `rgba(255,224,160,${(0.9 - tp * 0.5).toFixed(2)})`;
    g.beginPath();
    g.moveTo(hx + 14, hy - 2); g.lineTo(hx - 8, hy - 12); g.lineTo(hx - 2, hy + 8);
    g.closePath(); g.fill();
    g.restore();
  }
}

/** ② 鎏金砖：金砖发光脉动 + 时间涟漪扩散 */
function demoGold(g, t) {
  const pulse = (Math.sin(t * 0.004) + 1) / 2;
  /* 外发光 */
  const glow = g.createRadialGradient(0, 0, 20, 0, 0, 150);
  glow.addColorStop(0, `rgba(255,214,90,${(0.4 + pulse * 0.25).toFixed(2)})`);
  glow.addColorStop(1, 'rgba(255,214,90,0)');
  g.fillStyle = glow;
  g.beginPath(); g.arc(0, 0, 150, 0, TAU); g.fill();

  /* 时间涟漪（多圈扩散，提示"时间变慢"） */
  for (let i = 0; i < 3; i++) {
    const rp = ((t * 0.0007 + i / 3) % 1);
    g.strokeStyle = `rgba(140,220,255,${((1 - rp) * 0.5).toFixed(2)})`;
    g.lineWidth = 3;
    g.beginPath();
    g.arc(0, 0, 60 + rp * 130, 0, TAU);
    g.stroke();
  }

  /* 金砖（微浮动 + 星光点缀） */
  const fy = Math.sin(t * 0.003) * 6;
  demoBrick(g, 0, fy, 130, 52, { face: '#e8b840', top: '#ffd96a', side: '#b0821e', mortar: '#fff0c0' });
  g.save();
  g.globalAlpha = 0.7 + pulse * 0.3;
  g.fillStyle = '#fff6d0';
  for (let i = 0; i < 4; i++) {
    const a = t * 0.0012 + (i * TAU) / 4;
    const sx = Math.cos(a) * 86, sy = fy + Math.sin(a) * 44;
    starPath(g, sx, sy, 7, 3);
    g.fill();
  }
  g.restore();

  /* 时钟表盘意象（左上，指针缓慢 = 慢动作） */
  g.save();
  g.translate(-150, -78);
  g.fillStyle = 'rgba(30,40,70,0.75)';
  g.beginPath(); g.arc(0, 0, 34, 0, TAU); g.fill();
  g.strokeStyle = '#8ae8ff'; g.lineWidth = 4;
  g.beginPath(); g.arc(0, 0, 34, 0, TAU); g.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i * TAU) / 12;
    g.beginPath();
    g.moveTo(Math.cos(a) * 26, Math.sin(a) * 26);
    g.lineTo(Math.cos(a) * 30, Math.sin(a) * 30);
    g.stroke();
  }
  const slowA = -Math.PI / 2 + t * 0.0004;               // 极慢秒针
  g.strokeStyle = '#ffd25a'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(slowA) * 24, Math.sin(slowA) * 24); g.stroke();
  g.restore();
}

/** ③ 铁甲砖：三连敲击 + 勾缝剥落 + 剩余血量指示 */
function demoArmor(g, t) {
  const period = 2300;
  const hits = 3;
  const seg = period / hits;
  const idx = Math.min(hits, Math.floor((t % (period + 600)) / seg));
  const inSeg = ((t % (period + 600)) % seg) / seg;
  const kick = idx < hits ? Math.sin(Math.min(1, inSeg * 3) * Math.PI) : 0;

  /* 剩余血量指示（×n 铁牌） */
  const left = hits - idx;
  g.save();
  g.translate(128, -70);
  g.rotate(0.12);
  fillRR(g, -34, -22, 68, 44, 8, '#46525e');
  g.strokeStyle = '#2c3640'; g.lineWidth = 3;
  roundRect(g, -34, -22, 68, 44, 8); g.stroke();
  posterText(g, `x${Math.max(1, left)}`, 0, 10, 30, left > 1 ? '#ffd25a' : '#ff8a6a', '#2c1208', 'rgba(0,0,0,0.4)');
  g.restore();

  /* 铁甲砖（受击震颤 + 钢带） */
  const shake = kick * 5;
  demoBrick(g, shake * rand(-1, 1) * 0.5, shake * rand(-1, 1) * 0.5, 130, 52,
    { face: '#8a4a5e', top: '#a86278', side: '#5e2f40', mortar: '#e8c8d4' });
  /* 钢带（覆盖在砖上） */
  g.save();
  g.translate(shake * rand(-1, 1) * 0.5, shake * rand(-1, 1) * 0.5);
  for (const yy of [-13, 13]) {
    const sg = g.createLinearGradient(0, yy - 5, 0, yy + 5);
    sg.addColorStop(0, '#b8c4d2'); sg.addColorStop(0.5, '#6a7888'); sg.addColorStop(1, '#46525e');
    g.fillStyle = sg;
    g.fillRect(-65, yy - 5, 130, 10);
    g.strokeStyle = '#2c3640'; g.lineWidth = 1.4;
    g.strokeRect(-65, yy - 5, 130, 10);
    g.fillStyle = '#d8e2ea';
    for (const rx of [-50, 0, 50]) {
      g.beginPath(); g.arc(rx, yy, 2.6, 0, TAU); g.fill();
    }
  }
  g.restore();

  /* 勾缝剥落（每被敲一次飞出白色砂浆渣） */
  if (idx > 0 && idx < hits && inSeg < 0.25) {
    g.save();
    for (let i = 0; i < 5; i++) {
      const fa = 1 - inSeg / 0.25;
      g.globalAlpha = fa;
      g.fillStyle = '#e8c8d4';
      const a = (i / 5) * TAU + idx;
      g.beginPath();
      g.arc(Math.cos(a) * (10 + inSeg * 120), Math.sin(a) * (8 + inSeg * 90), 3.4, 0, TAU);
      g.fill();
    }
    g.restore();
  }

  /* 敲击锤（快速三点连击动画） */
  const hamAng = -0.7 - kick * 0.9;
  demoHammer(g, -104, -58, hamAng + 2.4, 1.05);
}

const DEMOS = { swipe: demoSwipe, gold: demoGold, armor: demoArmor };

export { Guide };
