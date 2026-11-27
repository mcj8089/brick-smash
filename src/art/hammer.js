/**
 * ============================================================================
 * hammer.js —— 大锤视觉层（跟随指针的双手大锤）
 * ----------------------------------------------------------------------------
 * 纯视觉层，不参与任何判定（判定与原作 1:1）。设计要点：
 *  · 造型：钢制大锤头（锻打棱面 + 铆接颊板 + 楔顶）+ 木纹柄身 + 皮革缠带握把，
 *    全部为分层设计化绘制（渐变/棱面高光/木纹/铆钉），非几何拼凑；
 *  · 手感：划速越快锤头越向前抡（swing 0~1），松柄待机时轻微呼吸浮动；
 *  · 命中：impact 0~1 驱动下劈回弹，配合拖尾火花/冲击环（fx.js）。
 * 指针本体不绘制十字光标 —— 大锤锤头即指针。
 * ============================================================================
 */
import { GAME_CONFIG } from '../../config/game.config.js';

const HM = GAME_CONFIG.hammer;
const lerp = (a, b, t) => (b - a) * t + a;

/* 运行时状态（engine 每帧喂入指针与命中信息） */
export const hammerState = {
  x: 0, y: 0,          // 锤头锚点（scene 坐标，平滑跟随指针）
  tx: 0, ty: 0,        // 目标（指针）位置
  swing: 0,            // 当前挥动量 0~1（平滑）
  targetSwing: 0,      // 目标挥动量（由划速决定）
  impact: 0,           // 命中动画进度 0~1（>0 播放中）
  dirX: 1,             // 划动方向（镜像翻转）
  visible: false,
  down: false,
};

/** 引擎每帧喂入：指针目标位置 + 当前划速 + 划动方向 */
export function feedHammer(px, py, speed, dirX, dtMs) {
  const k = 1 - Math.pow(0.0001, dtMs / 1000);       // 帧率无关平滑
  hammerState.tx = px; hammerState.ty = py;
  hammerState.x = lerp(hammerState.x, px, Math.min(1, k * 2.2));
  hammerState.y = lerp(hammerState.y, py, Math.min(1, k * 2.2));
  hammerState.targetSwing = Math.min(1, speed / HM.speedRef);
  hammerState.swing = lerp(hammerState.swing, hammerState.targetSwing, HM.swingLerp);
  if (Math.abs(dirX) > 0.4) hammerState.dirX = dirX > 0 ? 1 : -1;
}

/** 命中触发下劈动画 */
export function hammerImpact() {
  hammerState.impact = 1;
}

/**
 * 绘制大锤（scene 坐标系）
 * @param {CanvasRenderingContext2D} g
 * @param {number} dtMs 帧间隔（驱动 impact 衰减）
 */
export function drawHammer(g, dtMs) {
  const s = hammerState;
  if (!s.visible) return;

  /* impact 衰减 */
  if (s.impact > 0) {
    s.impact -= dtMs / HM.impactFrames;
    if (s.impact < 0) s.impact = 0;
  }

  g.save();
  g.translate(s.x, s.y);

  /* 基础角：右倾持锤 + 划速抡角 + 命中下劈（impact 先深后弹回） */
  const swingAng = s.swing * HM.maxSwing * s.dirX;
  const impactAng = s.impact > 0
    ? Math.sin(s.impact * Math.PI) * HM.impactKick * s.dirX
    : 0;
  const breathe = s.down ? 0 : Math.sin(performance.now() * 0.0024) * 0.05;
  g.rotate(0.5 + swingAng + impactAng + breathe);

  /* 高速挥动速度线（锤头后侧弧形残影） */
  if (s.swing > 0.45) {
    g.save();
    g.strokeStyle = `rgba(255,224,170,${(s.swing * 0.4).toFixed(3)})`;
    g.lineWidth = 3;
    g.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.arc(0, 0, 96 + i * 14, Math.PI * 0.62, Math.PI * 0.92);
      g.stroke();
    }
    g.restore();
  }

  drawHammerBody(g);

  g.restore();
}

/** 锤体绘制（原点 = 柄底握把中心，向上为 -y，锤头在顶端） */
function drawHammerBody(g) {
  /* ---- ① 木柄（微 S 曲线锥形柄，木纹 + 顶光） ---- */
  const handleGrad = g.createLinearGradient(-9, 0, 10, 0);
  handleGrad.addColorStop(0, '#8a5a2e');
  handleGrad.addColorStop(0.42, '#b5824a');
  handleGrad.addColorStop(0.62, '#c99a5e');
  handleGrad.addColorStop(1, '#6e4420');
  g.beginPath();
  g.moveTo(-7.5, 0);
  g.bezierCurveTo(-9, -34, -8.5, -64, -7, -96);      // 左缘
  g.lineTo(7, -96);
  g.bezierCurveTo(8.8, -60, 9.4, -30, 8, 0);         // 右缘
  g.closePath();
  g.fillStyle = handleGrad;
  g.fill();
  g.strokeStyle = '#4a2c12';
  g.lineWidth = 2;
  g.stroke();
  /* 木纹 */
  g.save();
  g.clip();
  g.strokeStyle = 'rgba(74,44,18,0.4)';
  g.lineWidth = 1.2;
  for (let i = 0; i < 4; i++) {
    const off = -4 + i * 3.4;
    g.beginPath();
    g.moveTo(off, -6);
    g.bezierCurveTo(off + 1.6, -36, off - 1.4, -66, off + 0.8, -94);
    g.stroke();
  }
  g.restore();

  /* ---- ② 皮革缠带握把（底部 34px，斜向缠带 + 缝线） ---- */
  g.save();
  g.beginPath();
  g.moveTo(-8.2, 0);
  g.lineTo(-7.4, -36);
  g.lineTo(8.4, -36);
  g.lineTo(8.6, 0);
  g.closePath();
  g.clip();
  const gripGrad = g.createLinearGradient(-9, 0, 10, 0);
  gripGrad.addColorStop(0, '#5e3218');
  gripGrad.addColorStop(0.45, '#8a4e26');
  gripGrad.addColorStop(1, '#4a2410');
  g.fillStyle = gripGrad;
  g.fillRect(-10, -38, 22, 40);
  g.strokeStyle = 'rgba(34,16,6,0.75)';
  g.lineWidth = 3;
  for (let y = -6; y > -36; y -= 7.5) {              // 斜向缠带
    g.beginPath();
    g.moveTo(-11, y);
    g.lineTo(11, y - 4.4);
    g.stroke();
  }
  g.strokeStyle = 'rgba(240,210,160,0.35)';
  g.lineWidth = 1;
  for (let y = -9; y > -36; y -= 7.5) {              // 缝线高光
    g.beginPath();
    g.moveTo(-11, y - 1.6);
    g.lineTo(11, y - 6);
    g.stroke();
  }
  g.restore();
  /* 柄尾挂绳孔 + 皮绳 */
  g.fillStyle = '#3a1e0c';
  g.beginPath();
  g.arc(0, -2.5, 2.6, 0, Math.PI * 2);
  g.fill();

  /* ---- ③ 锤头（锻钢，带颊板/楔顶/铆钉/钢印） ---- */
  g.save();
  g.translate(0, -108);

  /* 颈部连接箍 */
  g.fillStyle = '#5a6878';
  g.fillRect(-8.5, 8, 17, 8);
  g.fillStyle = 'rgba(255,255,255,0.25)';
  g.fillRect(-8.5, 8, 17, 2.4);

  /* 主体：圆角厚钢块（左打击面略外扩，锻打感） */
  const headGrad = g.createLinearGradient(-30, -26, 26, 26);
  headGrad.addColorStop(0, '#c4ced8');
  headGrad.addColorStop(0.4, '#8a98a8');
  headGrad.addColorStop(0.75, '#5a6878');
  headGrad.addColorStop(1, '#3c4854');
  g.beginPath();
  g.moveTo(-34, -18);                                  // 左上（打击面外扩）
  g.quadraticCurveTo(-38, 0, -34, 16);
  g.quadraticCurveTo(-20, 24, 0, 24);
  g.quadraticCurveTo(22, 24, 30, 14);
  g.quadraticCurveTo(34, 0, 30, -14);
  g.quadraticCurveTo(22, -24, 0, -24);
  g.quadraticCurveTo(-20, -24, -34, -18);
  g.closePath();
  g.fillStyle = headGrad;
  g.fill();
  g.strokeStyle = '#2c3640';
  g.lineWidth = 2.4;
  g.stroke();

  /* 锻打棱面高光（上部斜向亮面） */
  g.save();
  g.clip();
  const facet = g.createLinearGradient(-30, -24, 10, 6);
  facet.addColorStop(0, 'rgba(235,244,252,0.55)');
  facet.addColorStop(0.6, 'rgba(235,244,252,0.08)');
  facet.addColorStop(1, 'rgba(235,244,252,0)');
  g.fillStyle = facet;
  g.beginPath();
  g.moveTo(-32, -20);
  g.lineTo(28, -20);
  g.lineTo(6, 4);
  g.lineTo(-26, 2);
  g.closePath();
  g.fill();
  /* 打击面磨损痕（弧形擦痕） */
  g.strokeStyle = 'rgba(40,50,60,0.4)';
  g.lineWidth = 1.4;
  for (let i = 0; i < 3; i++) {
    g.beginPath();
    g.arc(-30, -1, 10 + i * 5, -0.5, 0.6);
    g.stroke();
  }
  g.restore();

  /* 颊板铆接条（两道竖向接缝 + 铆钉） */
  g.strokeStyle = '#39434e';
  g.lineWidth = 2;
  for (const x of [-14, 12]) {
    g.beginPath();
    g.moveTo(x, -21);
    g.lineTo(x, 21);
    g.stroke();
  }
  for (const x of [-14, 12]) {
    for (const y of [-12, 0, 12]) {
      g.fillStyle = '#d8e2ea';
      g.beginPath(); g.arc(x, y, 2.1, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(20,28,36,0.5)';
      g.beginPath(); g.arc(x + 0.7, y + 0.7, 1, 0, Math.PI * 2); g.fill();
    }
  }

  /* 楔顶（顶部梯形钢楔，防裂箍） */
  g.beginPath();
  g.moveTo(-12, -24);
  g.lineTo(12, -24);
  g.lineTo(8, -33);
  g.lineTo(-8, -33);
  g.closePath();
  const wedgeGrad = g.createLinearGradient(0, -33, 0, -24);
  wedgeGrad.addColorStop(0, '#a8b4c0');
  wedgeGrad.addColorStop(1, '#5a6878');
  g.fillStyle = wedgeGrad;
  g.fill();
  g.strokeStyle = '#2c3640';
  g.lineWidth = 1.6;
  g.stroke();

  /* 钢印 logo（锤头中央压印的菱形厂标） */
  g.save();
  g.translate(0, 2);
  g.rotate(-0.06);
  g.strokeStyle = 'rgba(30,38,46,0.55)';
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(0, -7); g.lineTo(6, 0); g.lineTo(0, 7); g.lineTo(-6, 0);
  g.closePath();
  g.stroke();
  g.fillStyle = 'rgba(30,38,46,0.45)';
  g.beginPath();
  g.arc(0, 0, 2, 0, Math.PI * 2);
  g.fill();
  g.restore();

  g.restore();
}
