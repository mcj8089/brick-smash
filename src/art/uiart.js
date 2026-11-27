/**
 * ============================================================================
 * uiart.js —— 画布 UI 层（HUD / 菜单 / 慢动作滤镜 / 里程碑横幅 / LOGO）
 * ----------------------------------------------------------------------------
 * 全部 UI 由 Canvas 绘制成套工地主题：铆钉钢板 + 木板 + 螺栓按钮，带材质光影，
 * 禁止极简线条占位。菜单命中区域（menuHit）与绘制（drawMenus）共用同一几何表。
 * ============================================================================
 */
import { GAME_CONFIG } from '../../config/game.config.js';
import { t } from '../../config/locales.js';
import { roundRect, toonText, posterText, fillRR, vGrad, ease } from './util.js';

const TH = GAME_CONFIG.theme.ui;

/**
 * 左对齐海报字（HUD 专用）：toonText/posterText 固定居中对齐，
 * HUD 左上角分数需要左对齐 —— 手动实现阴影+描边+填充三层绘制。
 */
function posterTextLeft(g, text, x, y, size, fill, stroke, shadow) {
  g.save();
  g.font = `900 ${size}px "Comic Sans MS","Comic Sans","Chalkboard SE","Marker Felt","Microsoft YaHei",cursive`;
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const lw = Math.max(3, size / 6.5);
  if (shadow && shadow !== 'transparent') {
    g.lineWidth = lw;
    g.strokeStyle = shadow;
    g.strokeText(text, x, y + size * 0.07);
  }
  g.lineWidth = lw;
  g.strokeStyle = stroke;
  g.strokeText(text, x, y);
  g.fillStyle = fill;
  g.fillText(text, x, y);
  g.restore();
}

/* ============================ 菜单页标识常量 ============================ */
/* drawMenus / menuHit / engine 共用（state.menus.active 的合法取值） */
export const MENU_MAIN = 'main';
export const MENU_PAUSE = 'pause';
export const MENU_SCORE = 'score';

/* ================================ LOGO ================================ */

/**
 * 游戏标志：斜置大锤 + 半截红砖 + 标题字（开屏/分享卡片/主菜单共用）
 * @param {CanvasRenderingContext2D} g
 * @param {number} x,y,w,h 目标区域
 * @param {number} [time] 动画时间（s，0 为静态）
 */
export function drawLogo(g, x, y, w, h, time = 0) {
  g.save();
  g.translate(x + w / 2, y + h / 2);
  const s = Math.min(w / 460, h / 240);
  g.scale(s, s);

  /* 半截红砖（被砸开的造型：斜断面 + 碎渣），置于左下角 */
  g.save();
  g.translate(-152, 66);
  g.rotate(-0.1);
  /* 砖下半 */
  g.beginPath();
  g.moveTo(-64, -8);
  g.lineTo(64, -8);
  g.lineTo(58, 26);
  g.lineTo(-58, 26);
  g.closePath();
  const brickGrad = g.createLinearGradient(0, -8, 0, 26);
  brickGrad.addColorStop(0, '#e07a52');
  brickGrad.addColorStop(0.55, '#c4593a');
  brickGrad.addColorStop(1, '#8f3a22');
  g.fillStyle = brickGrad;
  g.fill();
  g.strokeStyle = '#5e2412';
  g.lineWidth = 4;
  g.stroke();
  /* 断面粗糙纹理 */
  g.strokeStyle = 'rgba(94,36,18,0.6)';
  g.lineWidth = 2;
  for (let i = -2; i <= 2; i++) {
    g.beginPath();
    g.moveTo(i * 22, -8);
    g.lineTo(i * 22 - 6, 22);
    g.stroke();
  }
  /* 砖顶砂浆层 */
  g.fillStyle = '#d9c1a3';
  g.fillRect(-64, -13, 128, 7);
  /* 断口碎渣 */
  g.fillStyle = '#c4593a';
  g.beginPath(); g.moveTo(66, -4); g.lineTo(78, 6); g.lineTo(64, 10); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(-70, 0); g.lineTo(-82, 10); g.lineTo(-66, 14); g.closePath(); g.fill();
  g.restore();

  /* 大锤（右上角斜悬，带落锤动画摆动，避开标题字） */
  g.save();
  g.translate(176, -46);
  const swing = time ? Math.sin(time * 3.2) * 0.1 + 0.25 : 0.25;
  g.rotate(0.5 + swing * 0.6);
  g.scale(1.18, 1.18);
  /* 柄 */
  const hg = g.createLinearGradient(-8, 0, 8, 0);
  hg.addColorStop(0, '#8a5a2e'); hg.addColorStop(0.5, '#c99a5e'); hg.addColorStop(1, '#6e4420');
  g.beginPath();
  g.roundRect ? g.roundRect(-8, 0, 16, 96, 7) : g.rect(-8, 0, 16, 96);
  g.fillStyle = hg;
  g.fill();
  g.strokeStyle = '#4a2c12';
  g.lineWidth = 3;
  g.stroke();
  /* 握把缠带 */
  g.fillStyle = '#7a4218';
  g.fillRect(-9, 62, 18, 32);
  g.strokeStyle = 'rgba(40,18,6,0.7)';
  g.lineWidth = 2.4;
  for (let yy = 66; yy < 94; yy += 6) {
    g.beginPath(); g.moveTo(-9, yy); g.lineTo(9, yy + 3); g.stroke();
  }
  /* 锤头 */
  g.translate(0, -14);
  const hg2 = g.createLinearGradient(-34, -22, 30, 22);
  hg2.addColorStop(0, '#c4ced8'); hg2.addColorStop(0.5, '#8a98a8'); hg2.addColorStop(1, '#46525e');
  g.beginPath();
  g.roundRect ? g.roundRect(-36, -24, 72, 48, 12) : g.rect(-36, -24, 72, 48);
  g.fillStyle = hg2;
  g.fill();
  g.strokeStyle = '#2c3640';
  g.lineWidth = 3.4;
  g.stroke();
  /* 锤头棱面高光 + 铆钉 */
  g.fillStyle = 'rgba(240,248,255,0.4)';
  g.beginPath();
  g.moveTo(-30, -18); g.lineTo(26, -18); g.lineTo(8, 0); g.lineTo(-26, 0);
  g.closePath(); g.fill();
  g.fillStyle = '#d8e2ea';
  for (const rx of [-14, 14]) for (const ry of [-10, 10]) {
    g.beginPath(); g.arc(rx, ry, 2.6, 0, Math.PI * 2); g.fill();
  }
  g.restore();

  /* 标题字（双层厚描边海报字，两行错位排版） */
  posterText(g, 'BRICK', -34, -34, 76, '#ffd25a', '#7a3a1a', 'rgba(20,10,4,0.55)');
  posterText(g, 'SMASH', 26, 48, 76, '#ffefc0', '#7a3a1a', 'rgba(20,10,4,0.55)');

  g.restore();
}

/* ================================ 通用元件 ================================ */

/** 钢板螺栓按钮（工地主题：钢板面板 + 四角螺栓 + 厚底阴影） */
function drawButton(g, cx, cy, w, h, label, kind) {
  const x = cx - w / 2, y = cy - h / 2;
  const body = kind === 'alt' ? TH.btnBody2 : TH.btnBody;
  const edge = kind === 'alt' ? TH.btnEdge2 : TH.btnEdge;
  const bottom = kind === 'alt' ? TH.btnBottom2 : TH.btnBottom;

  /* 底座阴影 */
  g.fillStyle = 'rgba(20,10,4,0.45)';
  roundRect(g, x - 3, y + 5, w + 6, h + 6, 16);
  g.fill();

  /* 钢板主体（垂直渐变 + 边框） */
  const grad = vGrad(g, 0, y, y + h, body[0], body[2]);
  roundRect(g, x, y, w, h, 14);
  g.fillStyle = grad;
  g.fill();
  g.strokeStyle = edge;
  g.lineWidth = 3.5;
  g.stroke();

  /* 顶部高光条（金属反光） */
  g.save();
  roundRect(g, x, y, w, h, 14);
  g.clip();
  g.fillStyle = 'rgba(255,255,255,0.3)';
  roundRect(g, x + 6, y + 4, w - 12, h * 0.34, 10);
  g.fill();

  /* 四角螺栓 */
  for (const [bx, by] of [[x + 13, y + 13], [x + w - 13, y + 13], [x + 13, y + h - 13], [x + w - 13, y + h - 13]]) {
    g.fillStyle = 'rgba(40,26,12,0.55)';
    g.beginPath(); g.arc(bx + 1, by + 1.4, 4.6, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#e8d8b0';
    g.beginPath(); g.arc(bx, by, 4.2, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(60,40,16,0.7)';
    g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(bx - 2.6, by); g.lineTo(bx + 2.6, by); g.stroke();
  }
  g.restore();

  /* 文字 */
  toonText(g, label, cx, cy + h * 0.17, h * 0.46, '#fff8e8', bottom, h * 0.09);
}

/** 木纹标题横匾（菜单标题底板） */
function drawPlankTitle(g, cx, cy, text, size) {
  g.save();
  const w = text.length * size * 0.72 + 90;
  const h = size * 1.7;
  /* 木板 */
  const grad = vGrad(g, 0, cy - h / 2, cy + h / 2, '#8a5a30', '#54331a');
  fillRR(g, cx - w / 2, cy - h / 2, w, h, 12, grad);
  g.strokeStyle = '#3a2210';
  g.lineWidth = 4;
  roundRect(g, cx - w / 2, cy - h / 2, w, h, 12);
  g.stroke();
  /* 木纹 */
  g.save();
  roundRect(g, cx - w / 2, cy - h / 2, w, h, 12);
  g.clip();
  g.strokeStyle = 'rgba(40,22,8,0.35)';
  g.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    const yy = cy - h / 2 + h * (0.25 + i * 0.18);
    g.beginPath();
    g.moveTo(cx - w / 2 + 8, yy);
    g.bezierCurveTo(cx - w / 6, yy - 5, cx + w / 6, yy + 5, cx + w / 2 - 8, yy);
    g.stroke();
  }
  g.restore();
  posterText(g, text, cx, cy + size * 0.36, size, '#ffe8b0', '#3a1e08', 'rgba(20,10,4,0.6)');
  g.restore();
}

/* ================================ HUD ================================ */

/**
 * 绘制 HUD（对局中）：分数 / 砖数 / 暂停按钮 / 慢动作条
 * @param {boolean} inGame 是否对局中
 * @param {boolean} menuVisible 菜单可见（HUD 隐藏）
 * @param {number} slowmoPct 慢动作剩余 0~1
 */
export function drawHud(g, w, h, snap, inGame, menuVisible, slowmoPct) {
  if (menuVisible) return;
  const left = -w / 2, top = -h / 2;

  /* 分数（左对齐海报字：posterText 为居中对齐，此处手动左对齐避免左侧出屏） */
  if (!snap.casual) {
    posterTextLeft(g, `${t('hudScore')} ${snap.score}`, left + 26, top + 58, 34, '#ffe8b0', '#5a2c10', 'rgba(20,10,4,0.5)');
    g.font = '700 17px "Comic Sans MS","Microsoft YaHei",sans-serif';
    g.textAlign = 'left';
    g.fillStyle = 'rgba(255,232,190,0.65)';
    g.fillText(`${t('hudSmashed')}: ${snap.smashed}`, left + 27, top + 86);
  } else {
    posterTextLeft(g, `${t('casualSmashed')}: ${snap.smashed}`, left + 26, top + 58, 30, '#ffe8b0', '#5a2c10', 'rgba(20,10,4,0.5)');
  }

  /* 暂停按钮（钢板圆钮，命中区见 engine._hitPauseBtn） */
  const bx = w / 2 - 74, by = top + 26;
  g.fillStyle = 'rgba(20,10,4,0.4)';
  g.beginPath(); g.arc(bx + 2, by + 3, 27, 0, Math.PI * 2); g.fill();
  const pg = vGrad(g, 0, by - 24, by + 24, '#9aa8b8', '#4a5662');
  g.fillStyle = pg;
  g.beginPath(); g.arc(bx, by, 26, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#2c3640'; g.lineWidth = 3;
  g.beginPath(); g.arc(bx, by, 26, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#242e38';
  g.fillRect(bx - 8, by - 10, 6, 20);
  g.fillRect(bx + 3, by - 10, 6, 20);

  /* 慢动作条（原作 slowmo__bar：剩余比例横条） */
  if (slowmoPct > 0) {
    const bw = 150, bh = 12;
    const sx = bx - bw / 2, sy = by + 44;
    g.fillStyle = 'rgba(20,10,4,0.55)';
    roundRect(g, sx - 3, sy - 3, bw + 6, bh + 6, 8); g.fill();
    g.fillStyle = '#1c1410';
    roundRect(g, sx, sy, bw, bh, 6); g.fill();
    if (slowmoPct > 0.02) {
      const grad = g.createLinearGradient(sx, 0, sx + bw, 0);
      grad.addColorStop(0, '#8ae8ff');
      grad.addColorStop(1, '#e0c8ff');
      g.fillStyle = grad;
      roundRect(g, sx, sy, Math.max(6, bw * slowmoPct), bh, 6); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.4)';
      roundRect(g, sx + 3, sy + 2, Math.max(3, bw * slowmoPct - 6), 3, 2); g.fill();
    }
  }
}

/* ================================ 慢动作滤镜 ================================ */

/** 慢动作全屏效果：冷色罩 + 边缘暗角 + 内圈涟漪 */
export function drawSlowmoOverlay(g, w, h, pct) {
  g.save();
  g.fillStyle = 'rgba(80,140,220,0.14)';
  g.fillRect(-w / 2, -h / 2, w, h);
  const vg = g.createRadialGradient(0, 0, Math.min(w, h) * 0.3, 0, 0, Math.max(w, h) * 0.72);
  vg.addColorStop(0, 'rgba(30,60,140,0)');
  vg.addColorStop(1, `rgba(30,60,140,${(0.42 * pct).toFixed(3)})`);
  g.fillStyle = vg;
  g.fillRect(-w / 2, -h / 2, w, h);
  /* 呼吸涟漪圈 */
  const t = (performance.now() % 1400) / 1400;
  g.strokeStyle = `rgba(160,220,255,${((1 - t) * 0.25).toFixed(3)})`;
  g.lineWidth = 3;
  g.beginPath();
  g.arc(0, 0, Math.min(w, h) * (0.24 + t * 0.3), 0, Math.PI * 2);
  g.stroke();
  g.restore();
}

/* ================================ 里程碑横幅 ================================ */

let _bannerText = '';
let _bannerTime = 0;
const BANNER_DUR = 2100;

/** 引擎调用：传字符串显示横幅，传数字推进计时 */
export function milestoneBanner(arg) {
  if (typeof arg === 'string') { _bannerText = arg; _bannerTime = BANNER_DUR; }
  else if (_bannerTime > 0) _bannerTime -= arg;
}

/** 里程碑横幅绘制（对局中由引擎直接调用，最上层显示） */
export function drawBanner(g, w) {
  if (_bannerTime <= 0) return;
  const tIn = 1 - _bannerTime / BANNER_DUR;
  const alpha = tIn < 0.12 ? tIn / 0.12 : (tIn > 0.8 ? (1 - tIn) / 0.2 : 1);
  const slide = (1 - ease.outCubic(Math.min(1, tIn * 4))) * 60;
  g.save();
  g.globalAlpha = Math.max(0, Math.min(1, alpha));
  g.translate(slide, 0);
  /* 横匾 */
  const size = 34;
  const bw = _bannerText.length * size * 0.66 + 110;
  const grad = vGrad(g, 0, -34, 34, '#8a5a30', '#54331a');
  fillRR(g, -bw / 2, -32, bw, 64, 14, grad);
  g.strokeStyle = '#3a2210'; g.lineWidth = 4;
  roundRect(g, -bw / 2, -32, bw, 64, 14); g.stroke();
  /* 两侧螺栓 */
  for (const bx of [-bw / 2 + 20, bw / 2 - 20]) {
    g.fillStyle = '#e8d8b0';
    g.beginPath(); g.arc(bx, 0, 5, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(60,40,16,0.7)'; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(bx - 3, 0); g.lineTo(bx + 3, 0); g.stroke();
  }
  posterText(g, _bannerText, 0, 12, size, '#ffe8b0', '#3a1e08', 'rgba(20,10,4,0.55)');
  g.restore();
}

/* ================================ 菜单 ================================ */

/* 按钮几何表（相对画面中心的布局，menuHit 与 drawMenus 共用） */
function menuGeom(w, h, menu) {
  const bw = Math.min(320, w * 0.42), bh = 68;
  if (menu === 'main') {
    return {
      logo: { x: 0, y: -h * 0.26, w: 430, hh: 220 },
      best: { y: -h * 0.05 },
      btns: [
        { id: 'play', label: t('menuPlay'), x: 0, y: h * 0.1, w: bw, h: bh },
        { id: 'casual', label: t('menuCasual'), x: 0, y: h * 0.1 + bh + 18, w: bw, h: bh, kind: 'alt' },
        { id: 'share', label: t('menuShare'), x: 0, y: h * 0.1 + (bh + 18) * 2, w: bw, h: bh, kind: 'alt' },
      ],
    };
  }
  if (menu === 'pause') {
    return {
      title: t('pauseTip'),
      btns: [
        { id: 'resume', label: t('resumeBtn'), x: 0, y: 10, w: bw, h: bh },
        { id: 'pause-menu', label: t('btnMenu'), x: 0, y: 10 + bh + 18, w: bw, h: bh, kind: 'alt' },
      ],
    };
  }
  /* score */
  return {
    title: t('overTitle'),
    panel: { y: 26, w: Math.min(420, w * 0.6), h: 150 },
    btns: [
      { id: 'again', label: t('btnRestart'), x: 0, y: h * 0.14 + 140, w: bw, h: bh },
      { id: 'share', label: t('menuShare'), x: 0, y: h * 0.14 + 140 + bh + 16, w: bw, h: bh, kind: 'alt' },
      { id: 'score-menu', label: t('btnMenu'), x: 0, y: h * 0.14 + 140 + (bh + 16) * 2, w: bw, h: bh, kind: 'alt' },
    ],
  };
}

/** 绘制主菜单 / 暂停 / 结算 */
export function drawMenus(g, w, h, snap) {
  const geo = menuGeom(w, h, snap.menu);

  /* 半透明压暗（保持背景砖阵氛围可见） */
  g.fillStyle = 'rgba(16,10,6,0.45)';
  g.fillRect(-w / 2, -h / 2, w, h);

  if (snap.menu === 'main') {
    drawLogo(g, geo.logo.x - geo.logo.w / 2, geo.logo.y - geo.logo.hh / 2, geo.logo.w, geo.logo.hh);
    /* 最高分木牌 */
    drawPlankTitle(g, 0, geo.best.y, `${t('menuBest')}  ${snap.best}`, 30);
  } else {
    drawPlankTitle(g, 0, -h * 0.22, geo.title, 44);
  }

  /* 结算分数面板（钢板） */
  if (snap.menu === 'score' && geo.panel) {
    const p = geo.panel;
    const px = -p.w / 2, py = p.y - p.h / 2;
    g.fillStyle = 'rgba(20,10,4,0.5)';
    roundRect(g, px - 4, py + 6, p.w + 8, p.h + 8, 18); g.fill();
    const grad = vGrad(g, 0, py, py + p.h, '#4a3a2c', '#2c2118');
    roundRect(g, px, py, p.w, p.h, 16);
    g.fillStyle = grad; g.fill();
    g.strokeStyle = TH.panelEdge; g.lineWidth = 4;
    roundRect(g, px, py, p.w, p.h, 16); g.stroke();
    /* 螺栓 */
    for (const [bx, by] of [[px + 16, py + 16], [px + p.w - 16, py + 16], [px + 16, py + p.h - 16], [px + p.w - 16, py + p.h - 16]]) {
      g.fillStyle = '#c8b488';
      g.beginPath(); g.arc(bx, by, 4.4, 0, Math.PI * 2); g.fill();
    }
    /* 分数 */
    g.textAlign = 'left';
    g.font = '700 20px "Comic Sans MS","Microsoft YaHei",sans-serif';
    g.fillStyle = 'rgba(255,232,190,0.75)';
    g.fillText(t('panelScore'), px + 34, py + 46);
    g.font = '700 20px "Comic Sans MS","Microsoft YaHei",sans-serif';
    g.fillText(t('panelBest'), px + 34, py + 108);
    g.textAlign = 'right';
    g.font = '900 46px "Comic Sans MS","Microsoft YaHei",sans-serif';
    g.fillStyle = '#ffe8b0';
    g.fillText(String(snap.score), px + p.w - 34, py + 58);
    g.font = '900 30px "Comic Sans MS","Microsoft YaHei",sans-serif';
    g.fillStyle = '#8ae8ff';
    g.fillText(String(snap.best), px + p.w - 34, py + 112);
    /* 新纪录徽章 */
    if (snap.newRecord) {
      g.save();
      g.translate(px + p.w - 88, py - 6);
      g.rotate(-0.18);
      const bw2 = 120, bh2 = 40;
      const rg = vGrad(g, 0, -bh2 / 2, bh2 / 2, '#ff9a5a', '#e05a2a');
      fillRR(g, -bw2 / 2, -bh2 / 2, bw2, bh2, 10, rg);
      g.strokeStyle = '#8a2a0a'; g.lineWidth = 3;
      roundRect(g, -bw2 / 2, -bh2 / 2, bw2, bh2, 10); g.stroke();
      toonText(g, t('newBadge'), 0, 8, 24, '#fff4d8', '#8a2a0a', 4);
      g.restore();
    }
  }

  /* 按钮 */
  for (const b of geo.btns) {
    drawButton(g, b.x, b.y, b.w, b.h, b.label, b.kind);
  }

  /* 里程碑横幅最上层 */
  drawBanner(g, w);
}

/**
 * 菜单命中测试（与 drawMenus 同一几何表）
 * @returns {string|null} 按钮 id
 */
export function menuHit(w, h, x, y, snap) {
  const geo = menuGeom(w, h, snap.menu);
  for (const b of geo.btns) {
    if (Math.abs(x - b.x) <= b.w / 2 && Math.abs(y - b.y) <= b.h / 2) return b.id;
  }
  return null;
}
