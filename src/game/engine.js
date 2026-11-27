/**
 * ============================================================================
 * engine.js —— 核心引擎（玩法/物理/判定严格对齐参考原作，白名单 1:1）
 * ----------------------------------------------------------------------------
 * 与原作逐条对齐（config.gameplay 白名单）：
 *  · 生成节奏：spawnDelay = max(1400 - 砖数*3.1, 550)，spawnExtra 连补机制
 *  · 里程碑：金砖(慢动作)10、铁甲砖25、旋转砖25、双铁甲 2000 分
 *  · 物理：gravity 0.3 / airDrag 0.022 / 边界反弹 0.4 / backboardZ -400
 *  · 判定：划速阈值 60、hitDampening 0.1、hitRadius 50、沿途多点 hit-test
 *  · 计分：碎砖 +10 / 慢划 +5 / 休闲漏砖 -25 / 排位漏砖即结束
 *  · 慢动作：1500ms，按住 0.075 / 松开 0.3，gameSpeed 缓动 /22*lag
 *  · 渲染管线：法线光照 → 透视投影 → 深度排序 → 背板投影阴影 → 相机淡出
 * 视觉层全部替换为大锤砸砖主题（scene/brickart/hammer/fx）。
 * ============================================================================
 */
import { GAME_CONFIG } from '../../config/game.config.js';
import { GUIDE_STEPS } from '../../config/levels.js';
import { t } from '../../config/locales.js';
import { Audio2 } from '../core/audio.js';
import { Save } from '../core/save.js';
import { drawScene } from '../art/scene.js';
import { makeBrickModel, makeFragModel, drawPolyFace, drawFragFace } from '../art/brickart.js';
import { hammerState, feedHammer, hammerImpact, drawHammer } from '../art/hammer.js';
import { updateFx, drawFx, sparkBurst, crumbBurst, dustBurst, shockwave } from '../art/fx.js';
import { drawHud, drawMenus, MENU_MAIN, MENU_PAUSE, MENU_SCORE, menuHit, milestoneBanner, drawSlowmoOverlay, drawBanner } from '../art/uiart.js';
import { Guide } from './guide.js';

const GP = GAME_CONFIG.gameplay;
const TH = GAME_CONFIG.theme;

/* ================================ 数学工具 ================================ */
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, mix) => (b - a) * mix + a;
const random = (min, max) => Math.random() * (max - min) + min;
const pickOne = (arr) => arr[(Math.random() * arr.length) | 0];
const normalize = (v) => {
  const mag = Math.hypot(v.x, v.y, v.z);
  return { x: v.x / mag, y: v.y / mag, z: v.z / mag };
};
const addIdx = (a) => (b) => a + b;
const scaleVector = (scale) => (vector) => {
  vector.x *= scale; vector.y *= scale; vector.z *= scale;
};

/* ================================ 游戏状态 ================================ */

export const state = {
  game: {
    mode: 'ranked',        // 'ranked' | 'casual'
    time: 0,               // 当前局运行时间（ms）
    score: 0,
    brickCount: 0,         // 已砸碎砖数（原作 cubeCount）
    newRecord: false,
  },
  menus: { active: MENU_MAIN },
  guideActive: false,
};

const isInGame = () => !state.menus.active && !state.guideActive;
const isMenuVisible = () => !!state.menus.active;
const isCasualGame = () => state.game.mode === 'casual';
const isPaused = () => state.menus.active === MENU_PAUSE;

/* ================================ 冷却与生成器 ================================ */

const _allCooldowns = [];
function makeCooldown(rechargeTime, units = 1) {
  let timeRemaining = 0;
  let lastTime = 0;
  const initialOptions = { rechargeTime, units };
  const updateTime = () => {
    const now = state.game.time;
    if (now < lastTime) timeRemaining = 0;
    else {
      timeRemaining -= now - lastTime;
      if (timeRemaining < 0) timeRemaining = 0;
    }
    lastTime = now;
  };
  const cooldown = {
    canUse() {
      updateTime();
      return timeRemaining <= rechargeTime * (units - 1);
    },
    useIfAble() {
      const usable = this.canUse();
      if (usable) timeRemaining += rechargeTime;
      return usable;
    },
    mutate(options) {
      if (options.rechargeTime) {
        timeRemaining -= rechargeTime - options.rechargeTime;
        if (timeRemaining < 0) timeRemaining = 0;
        rechargeTime = options.rechargeTime;
      }
      if (options.units) units = options.units;
    },
    reset() {
      timeRemaining = 0; lastTime = 0;
      this.mutate(initialOptions);
    },
  };
  _allCooldowns.push(cooldown);
  return cooldown;
}
const resetAllCooldowns = () => _allCooldowns.forEach((c) => c.reset());

function makeSpawner({ chance, cooldownPerSpawn, maxSpawns }) {
  const cooldown = makeCooldown(cooldownPerSpawn, maxSpawns);
  return {
    shouldSpawn() { return Math.random() <= chance && cooldown.useIfAble(); },
    mutate(options) {
      if (options.chance) chance = options.chance;
      cooldown.mutate({ rechargeTime: options.cooldownPerSpawn, units: options.maxSpawns });
    },
  };
}

/* ================================ 3D 管线（对齐原作） ================================ */

function cloneVertices(vertices) {
  return vertices.map((v) => ({ x: v.x, y: v.y, z: v.z }));
}
function copyVerticesTo(arr1, arr2) {
  for (let i = 0; i < arr1.length; i++) {
    arr2[i].x = arr1[i].x; arr2[i].y = arr1[i].y; arr2[i].z = arr1[i].z;
  }
}
function computeTriMiddle(poly) {
  const v = poly.vertices;
  poly.middle.x = (v[0].x + v[1].x + v[2].x) / 3;
  poly.middle.y = (v[0].y + v[1].y + v[2].y) / 3;
  poly.middle.z = (v[0].z + v[1].z + v[2].z) / 3;
}
function computeQuadMiddle(poly) {
  const v = poly.vertices;
  poly.middle.x = (v[0].x + v[1].x + v[2].x + v[3].x) / 4;
  poly.middle.y = (v[0].y + v[1].y + v[2].y + v[3].y) / 4;
  poly.middle.z = (v[0].z + v[1].z + v[2].z + v[3].z) / 4;
}
function computePolyMiddle(poly) {
  poly.vertices.length === 3 ? computeTriMiddle(poly) : computeQuadMiddle(poly);
}
function computePolyDepth(poly) {
  computePolyMiddle(poly);
  const dX = poly.middle.x, dY = poly.middle.y;
  const dZ = poly.middle.z - GP.cameraDistance;
  poly.depth = Math.hypot(dX, dY, dZ);
}
function computePolyNormal(poly, normalName) {
  const v1 = poly.vertices[0], v2 = poly.vertices[1], v3 = poly.vertices[2];
  const ax = v1.x - v2.x, ay = v1.y - v2.y, az = v1.z - v2.z;
  const bx = v1.x - v3.x, by = v1.y - v3.y, bz = v1.z - v3.z;
  const nx = ay * bz - az * by;
  const ny = az * bx - ax * bz;
  const nz = ax * by - ay * bx;
  const mag = Math.hypot(nx, ny, nz);
  const n = poly[normalName];
  n.x = nx / mag; n.y = ny / mag; n.z = nz / mag;
}
/**
 * 顶点变换（平移/旋转/缩放，与原作 transformVertices 逐式一致）
 */
function transformVertices(vertices, target, tX, tY, tZ, rX, rY, rZ, sX, sY, sZ) {
  const sinX = Math.sin(rX), cosX = Math.cos(rX);
  const sinY = Math.sin(rY), cosY = Math.cos(rY);
  const sinZ = Math.sin(rZ), cosZ = Math.cos(rZ);
  vertices.forEach((v, i) => {
    const t = target[i];
    const x1 = v.x;
    const y1 = v.z * sinX + v.y * cosX;
    const z1 = v.z * cosX - v.y * sinX;
    const x2 = x1 * cosY - z1 * sinY;
    const y2 = y1;
    const z2 = x1 * sinY + z1 * cosY;
    const x3 = x2 * cosZ - y2 * sinZ;
    const y3 = x2 * sinZ + y2 * cosZ;
    const z3 = z2;
    t.x = x3 * sX + tX;
    t.y = y3 * sY + tY;
    t.z = z3 * sZ + tZ;
  });
}
const projectVertex = (v) => {
  const focalLength = GP.cameraDistance;
  const depth = focalLength / (GP.cameraDistance - v.z);
  v.x = v.x * depth;
  v.y = v.y * depth;
};
const projectVertexTo = (v, target) => {
  const focalLength = GP.cameraDistance;
  const depth = focalLength / (GP.cameraDistance - v.z);
  target.x = v.x * depth;
  target.y = v.y * depth;
};

/* ================================ 实体 ================================ */

const backboardZ = GP.backboardZ;
const cameraFadeStartZ = 0.45 * GP.cameraDistance;
const cameraFadeEndZ = 0.65 * GP.cameraDistance;
const cameraFadeRange = cameraFadeEndZ - cameraFadeStartZ;

class Entity {
  /**
   * @param {object} model 砖块/碎片模型
   * @param {object} palette 主题配色 {face,top,side,mortar}
   * @param {string} kind 'brick' | 'frag'
   */
  constructor(model, palette, kind) {
    this.model = model;
    this.kind = kind;
    this.palette = palette;
    this.vertices = cloneVertices(model.vertices);
    this.shadowVertices = cloneVertices(model.vertices);
    this.polys = model.polys.map((p, i) => ({
      vertices: p.vIndexes.map((vIndex) => this.vertices[vIndex]),
      kind: p.kind,
      seed: (i + 1) * 977 + (kind === 'frag' ? 13 : 0),
      entity: this,
      depth: 0,
      middle: { x: 0, y: 0, z: 0 },
      normalWorld: { x: 0, y: 0, z: 0 },
      normalCamera: { x: 0, y: 0, z: 0 },
      strokeWidth: 0,
      strokeColor: '#fff',
    }));
    this.shadowPolys = model.polys.map((p) => ({
      vertices: p.vIndexes.map((vIndex) => this.shadowVertices[vIndex]),
      normalWorld: { x: 0, y: 0, z: 0 },
    }));
    this.projected = { x: 0, y: 0 };
    this.fadeAlpha = 1;
    this.reset();
  }

  reset() {
    this.x = 0; this.y = 0; this.z = 0;
    this.xD = 0; this.yD = 0; this.zD = 0;
    this.rotateX = 0; this.rotateY = 0; this.rotateZ = 0;
    this.rotateXD = 0; this.rotateYD = 0; this.rotateZD = 0;
    this.scaleX = 1; this.scaleY = 1; this.scaleZ = 1;
    this.projected.x = 0; this.projected.y = 0;
    this.fadeAlpha = 1;
    this.hit = false;
    this.maxHealth = 0;
    this.health = 0;
    this.iron = false;
    this.gold = false;
    this.spinner = false;
  }

  transform() {
    transformVertices(
      this.model.vertices, this.vertices,
      this.x, this.y, this.z,
      this.rotateX, this.rotateY, this.rotateZ,
      this.scaleX, this.scaleY, this.scaleZ,
    );
    copyVerticesTo(this.vertices, this.shadowVertices);
  }

  project() {
    projectVertexTo(this, this.projected);
  }
}

/* --------------------------- 砖块管理（对象池） --------------------------- */

const targets = [];
const frags = [];

/* 砖块样式注册表：普通三色 + 铁甲 + 鎏金（对齐原作 3 常规色 + 线框 + 强化） */
const BRICK_STYLES = [
  { id: 'terra', pal: TH.bricks.terra },
  { id: 'slate', pal: TH.bricks.slate },
  { id: 'sand',  pal: TH.bricks.sand },
  { id: 'iron',  pal: TH.bricks.iron },
  { id: 'gold',  pal: TH.bricks.gold },
];
const targetPool = new Map(BRICK_STYLES.map((s) => [s.id, []]));
const fragPool = new Map(BRICK_STYLES.map((s) => [s.id, []]));

/* 砖块模型（实例共享 model，顶点数组各自 clone） */
const brickModel = makeBrickModel(GP.brickRadius * 1.12, GP.brickRadius * 0.42, GP.brickRadius * 0.42);
const fragModel = makeFragModel(GP.fragRadius * 0.5);

let slowmoSpawner, strongSpawner, spinnerSpawner;
let doubleStrong = false;

/**
 * 取一块新砖（对齐原作 getTarget：里程碑解锁 + 概率生成器 + 自旋参数）
 */
function getTarget() {
  if (doubleStrong && state.game.score <= GP.doubleStrongEnableScore) {
    doubleStrong = false;
  } else if (!doubleStrong && state.game.score > GP.doubleStrongEnableScore) {
    doubleStrong = true;
    strongSpawner.mutate({ maxSpawns: 2 });
  }

  /* 砖种参数（原作默认：常规色 / 1 血 / maxHealth 3） */
  let styleId = pickOne(['terra', 'slate', 'sand']);
  let health = 1;
  const spinner = state.game.brickCount >= GP.spinnerThreshold && isInGame() && spinnerSpawner.shouldSpawn();

  if (state.game.brickCount >= GP.slowmoThreshold && slowmoSpawner.shouldSpawn()) {
    styleId = 'gold';                                   // 鎏金砖 = 原作线框慢动作砖
  } else if (state.game.brickCount >= GP.strongThreshold && strongSpawner.shouldSpawn()) {
    styleId = 'iron';                                   // 铁甲砖 = 原作 3 血强化砖
    health = 3;
  }

  const target = obtainBrick(styleId);
  target.maxHealth = 3;
  target.health = health;
  target.iron = styleId === 'iron';
  target.gold = styleId === 'gold';
  updateTargetHealth(target, 0);

  /* 自旋（原作：随机双轴 ±0.05；旋转砖单轴 -0.25） */
  const spinSpeeds = [Math.random() * 0.1 - 0.05, Math.random() * 0.1 - 0.05];
  if (spinner) {
    spinSpeeds[0] = -0.25;
    spinSpeeds[1] = 0;
    target.rotateZ = random(0, TAU);
  }
  const axisOptions = [['x', 'y'], ['y', 'z'], ['z', 'x']];
  const axes = pickOne(axisOptions);
  spinSpeeds.forEach((spinSpeed, i) => {
    if (axes[i] === 'x') target.rotateXD = spinSpeed;
    else if (axes[i] === 'y') target.rotateYD = spinSpeed;
    else target.rotateZD = spinSpeed;
  });
  return target;
}

function obtainBrick(styleId) {
  const pool = targetPool.get(styleId);
  let target = pool.pop();
  if (!target) {
    const style = BRICK_STYLES.find((s) => s.id === styleId);
    target = new Entity(brickModel, style.pal, 'brick');
  }
  target.iron = styleId === 'iron';
  target.gold = styleId === 'gold';
  target._styleId = styleId;      /* 回收时按原样式入池 */
  return target;
}

/** 余血勾缝（对齐原作 updateTargetHealth：strokeWidth = health-1，砂浆色） */
function updateTargetHealth(target, healthDelta) {
  target.health += healthDelta;
  const strokeWidth = target.health - 1;
  const strokeColor = target.palette.mortar;
  for (const p of target.polys) {
    p.strokeWidth = strokeWidth;
    p.strokeColor = strokeColor;
  }
}

/* 回收统一走 Game._recycleTarget / _recycleFrag（按 _styleId 入池） */

/* --------------------------- 碎裂爆裂（对齐原作 createBurst） --------------------------- */

/* 预生成碎片母位：砖体 4x2x2 网格（16 块，体积贴合长方体） */
const _fragBase = (() => {
  const arr = [];
  const nx = 4, ny = 2, nz = 2;
  for (let ix = 0; ix < nx; ix++) {
    for (let iy = 0; iy < ny; iy++) {
      for (let iz = 0; iz < nz; iz++) {
        arr.push({
          x: (ix / (nx - 1) - 0.5) * 2 * GP.brickRadius * 1.12 * 0.72,
          y: (iy / (ny - 1) - 0.5) * 2 * GP.brickRadius * 0.42 * 0.72,
          z: (iz / (nz - 1) - 0.5) * 2 * GP.brickRadius * 0.42 * 0.72,
        });
      }
    }
  }
  return arr;
})();
const _fragPositions = _fragBase.map((v) => ({ ...v }));
const _fragPrev = _fragBase.map((v) => ({ ...v }));
const _fragVelocities = _fragBase.map((v) => ({ ...v }));
const _fragBaseNormals = _fragBase.map(normalize);
const _fragNormals = _fragBaseNormals.map((v) => ({ ...v }));
const fragCount = _fragBase.length;

/**
 * 砖块碎裂 → 碎片爆裂（对齐原作：前帧位置差 = 继承速度 + 法向爆速 + 随机扰动）
 */
function createBurst(target, force = 1, styleId) {
  transformVertices(
    _fragBase, _fragPositions,
    target.x, target.y, target.z,
    target.rotateX, target.rotateY, target.rotateZ, 1, 1, 1,
  );
  transformVertices(
    _fragBase, _fragPrev,
    target.x - target.xD, target.y - target.yD, target.z - target.zD,
    target.rotateX - target.rotateXD, target.rotateY - target.rotateYD, target.rotateZ - target.rotateZD, 1, 1, 1,
  );
  for (let i = 0; i < fragCount; i++) {
    _fragVelocities[i].x = _fragPositions[i].x - _fragPrev[i].x;
    _fragVelocities[i].y = _fragPositions[i].y - _fragPrev[i].y;
    _fragVelocities[i].z = _fragPositions[i].z - _fragPrev[i].z;
  }
  transformVertices(
    _fragBaseNormals, _fragNormals, 0, 0, 0,
    target.rotateX, target.rotateY, target.rotateZ, 1, 1, 1,
  );

  const burstSpeed = 2 * force;
  const randSpeed = 2 * force;
  const rotateScale = 0.015;
  for (let i = 0; i < fragCount; i++) {
    const position = _fragPositions[i];
    const velocity = _fragVelocities[i];
    const normal = _fragNormals[i];
    const frag = fragPool.get(styleId).pop() || new Entity(fragModel, target.palette, 'frag');
    frag.x = position.x; frag.y = position.y; frag.z = position.z;
    frag.rotateX = target.rotateX; frag.rotateY = target.rotateY; frag.rotateZ = target.rotateZ;
    frag.xD = velocity.x + normal.x * burstSpeed + Math.random() * randSpeed;
    frag.yD = velocity.y + normal.y * burstSpeed + Math.random() * randSpeed;
    frag.zD = velocity.z + normal.z * burstSpeed + Math.random() * randSpeed;
    frag.rotateXD = frag.xD * rotateScale;
    frag.rotateYD = frag.yD * rotateScale;
    frag.rotateZD = frag.zD * rotateScale;
    frags.push(frag);
  }
}

/* ================================ 输入状态 ================================ */

let pointerIsDown = false;
const pointerScreen = { x: 0, y: 0 };
const pointerScene = { x: 0, y: 0 };
const touchPoints = [];
const touchPointLife = GP.touchPointLife;
let _lastSwipeSound = 0;

/* ================================ 引擎主体 ================================ */

export class Game {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {object} hooks { onGameOver(score,newRecord), onShare(), onEvent(ev,data) }
   */
  constructor(canvas, hooks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.hooks = hooks || {};
    this.viewScale = 1;
    this.width = 0;
    this.height = 0;
    this.guide = new Guide(GUIDE_STEPS, () => this.finishGuide());

    slowmoSpawner = makeSpawner({ chance: GP.slowmoChance, cooldownPerSpawn: GP.slowmoCd, maxSpawns: GP.slowmoMax });
    strongSpawner = makeSpawner({ chance: GP.strongChance, cooldownPerSpawn: GP.strongCd, maxSpawns: GP.strongMax });
    spinnerSpawner = makeSpawner({ chance: GP.spinnerChance, cooldownPerSpawn: GP.spinnerCd, maxSpawns: GP.spinnerMax });

    /* 慢动作状态（原作：1500ms） */
    this.slowmoRemaining = 0;
    this.spawnTime = 0;
    this.spawnExtra = 0;
    this.spawnExtraDelay = 300;
    this.gameSpeed = 1;

    /* 里程碑横幅（每局一次性提示） */
    this.milestonesShown = new Set();
    this._slowSwipeHinted = false;   // 每局仅提示一次"划速不足"
    this._bindInput();
    this._resize();
    window.addEventListener('resize', () => this._resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this._resize(), 120));
  }

  /* ------------------------- 尺寸自适应（原作 viewScale=h/1000） ------------------------- */
  _resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, GAME_CONFIG.canvas.maxPixelRatio);
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.viewScale = h / GAME_CONFIG.canvas.designHeight;
    this.width = w / this.viewScale;
    this.height = h / this.viewScale;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.dpr = dpr;
  }

  /* ------------------------- 输入（对齐原作 pointer/touch 链路） ------------------------- */
  _bindInput() {
    const cv = this.canvas;
    const onDown = (x, y) => {
      if (!pointerIsDown) {
        pointerIsDown = true;
        pointerScreen.x = x; pointerScreen.y = y;
        hammerState.visible = true;
        hammerState.down = true;
        /* 立即换算 scene 坐标（菜单/暂停按钮命中测试当帧可用） */
        pointerScene.x = x / this.viewScale - this.width / 2;
        pointerScene.y = y / this.viewScale - this.height / 2;
        if (state.guideActive) { this.guide.tap(); return; }
        /* 暂停按钮命中（DOM 之外的画布按钮） */
        if (isInGame() && this._hitPauseBtn()) { this.pauseGame(); return; }
        if (isMenuVisible()) {
          const hit = menuHit(this.width, this.height, pointerScene.x, pointerScene.y, this.state_snapshot());
          if (hit) this._menuAction(hit);
        }
      }
    };
    const onMove = (x, y) => {
      if (pointerIsDown) { pointerScreen.x = x; pointerScreen.y = y; }
    };
    const onUp = () => {
      if (pointerIsDown) {
        pointerIsDown = false;
        hammerState.down = false;
        touchPoints.push({ touchBreak: true, life: touchPointLife });
      }
    };

    if ('PointerEvent' in window) {
      cv.addEventListener('pointerdown', (e) => e.isPrimary && onDown(e.clientX, e.clientY));
      cv.addEventListener('pointerup', (e) => e.isPrimary && onUp());
      cv.addEventListener('pointermove', (e) => e.isPrimary && onMove(e.clientX, e.clientY));
      document.body.addEventListener('mouseleave', onUp);
    } else {
      let activeTouchId = null;
      cv.addEventListener('touchstart', (e) => {
        if (!pointerIsDown) {
          const touch = e.changedTouches[0];
          activeTouchId = touch.identifier;
          onDown(touch.clientX, touch.clientY);
        }
      });
      cv.addEventListener('touchend', (e) => {
        for (const touch of e.changedTouches) {
          if (touch.identifier === activeTouchId) { onUp(); break; }
        }
      });
      cv.addEventListener('touchmove', (e) => {
        for (const touch of e.changedTouches) {
          if (touch.identifier === activeTouchId) { onMove(touch.clientX, touch.clientY); e.preventDefault(); break; }
        }
      }, { passive: false });
    }

    window.addEventListener('keydown', (e) => {
      if (e.key === 'p') { isPaused() ? this.resumeGame() : this.pauseGame(); }
    });
  }

  _hitPauseBtn() {
    const bx = this.width / 2 - 74, by = -this.height / 2 + 26;
    return Math.hypot(pointerScene.x - bx, pointerScene.y - by) < 34;
  }

  /** 菜单按钮动作（uiart 返回的 hit id） */
  _menuAction(hit) {
    Audio2.play('click');
    switch (hit) {
      case 'play': this.startGame('ranked'); break;
      case 'casual': this.startGame('casual'); break;
      case 'share': this.hooks.onShare && this.hooks.onShare(); break;
      case 'resume': this.resumeGame(); break;
      case 'pause-menu': this.toMenu(); break;
      case 'again': this.startGame(state.game.mode); break;
      case 'score-menu': this.toMenu(); break;
    }
  }

  /** 菜单命中测试所需快照 */
  state_snapshot() {
    return {
      menu: state.menus.active,
      score: state.game.score,
      best: Save.data.bestScore,
      casual: isCasualGame(),
      smashed: state.game.brickCount,
      newRecord: state.game.newRecord,
    };
  }

  /* ---------------- 调试/自动化只读句柄（不参与玩法逻辑） ----------------
   * 供 tools/*.cjs 自动化脚本读取内部状态：引导进度、菜单页、砖块投影坐标。
   * 命名以 debug 开头，与玩法属性明确区分，绘制/模拟流程不读取。 */
  get debugState() { return state; }
  get debugTargets() { return targets; }

  /* ------------------------- 局面控制 ------------------------- */

  start() {
    /* 主循环：frame 每帧自我调度（对齐原作 raf → frame → raf 链路）。
     * 注意：不能写成 raf 只调度 raf 自己 —— 否则 frame 永远不会被执行。 */
    if (this._rafStarted) return;
    this._rafStarted = true;
    let last = 0;
    const frame = (ts) => {
      requestAnimationFrame(frame);
      let frameTime = ts - last;
      last = ts;
      if (isPaused()) return;                       // 暂停：跳过模拟（对齐原作）
      if (frameTime < 0) frameTime = 17;
      else if (frameTime > 68) frameTime = 68;      // 最低 15fps
      this._tick(frameTime);
      this._draw(frameTime);
    };
    requestAnimationFrame(frame);
  }

  toMenu() {
    state.menus.active = MENU_MAIN;
    this.resetGame();
  }

  startGame(mode) {
    state.game.mode = mode;
    if (!Save.data.tutorialSeen) {
      state.guideActive = true;                     // 首次进入 → 新手引导
      this.guide.begin();
      state.menus.active = null;
      this.resetGame();
      return;
    }
    state.menus.active = null;
    this.resetGame();
  }

  finishGuide() {
    state.guideActive = false;
    Save.data.tutorialSeen = true;
    Save.save();
    this.resetGame();
  }

  resetGame() {
    while (targets.length) this._recycleTarget(targets.pop());
    while (frags.length) this._recycleFrag(frags.pop());
    state.game.time = 0;
    state.game.newRecord = false;
    resetAllCooldowns();
    this.setScore(0);
    this.setBrickCount(0);
    this.slowmoRemaining = 0;
    this.milestonesShown.clear();
    this._slowSwipeHinted = false;
    this.spawnTime = this._getSpawnDelay();
    doubleStrong = false;
    strongSpawner.mutate({ maxSpawns: 1 });
  }

  pauseGame() { isInGame() && (state.menus.active = MENU_PAUSE); }
  resumeGame() { isPaused() && (state.menus.active = null); }

  endGame() {
    state.menus.active = MENU_SCORE;
    onPointerUpAll();
    state.game.newRecord = state.game.score > Save.data.bestScore;
    if (state.game.newRecord) Save.data.bestScore = state.game.score;
    Save.addRound(state.game.score);
    Save.save();
    Audio2.play(state.game.newRecord ? 'record' : 'game_over');
    this.hooks.onGameOver && this.hooks.onGameOver(state.game.score, state.game.newRecord);
    this.hooks.onEvent && this.hooks.onEvent('game_over', { score: state.game.score, mode: state.game.mode });
  }

  setScore(score) { state.game.score = score; }
  incrementScore(inc) {
    if (isInGame()) state.game.score = Math.max(0, state.game.score + inc);
  }
  setBrickCount(count) { state.game.brickCount = count; }
  incrementBrickCount(inc) { if (isInGame()) state.game.brickCount += inc; }

  _getSpawnDelay() {
    return Math.max(GP.spawnDelayMax - state.game.brickCount * GP.spawnDelayPerCube, GP.spawnDelayMin);
  }

  _recycleTarget(target) {
    const id = target.gold ? 'gold' : target.iron ? 'iron' : target._styleId || 'terra';
    target.reset();
    targetPool.get(id).push(target);
  }
  _recycleFrag(frag) {
    frag.reset();
    fragPool.get(frag._styleId || 'terra').push(frag);
  }

  /* ================================ 主循环 tick（对齐原作） ================================ */
  _tick(frameTime) {
    const width = this.width, height = this.height;
    const centerX = width / 2, centerY = height / 2;
    const lag = frameTime / 16.6667;
    const simTime = this.gameSpeed * frameTime;
    const simSpeed = this.gameSpeed * lag;
    const dtReal = frameTime;

    state.game.time += simTime;

    /* --- 慢动作速度目标（原作 0.075/0.3，菜单按住 0.025） --- */
    let targetSpeed;
    if (this.slowmoRemaining > 0) {
      this.slowmoRemaining = Math.max(0, this.slowmoRemaining - simTime);
      targetSpeed = pointerIsDown ? GP.slowmoSpeedDown : GP.slowmoSpeedUp;
    } else {
      targetSpeed = (isMenuVisible() && pointerIsDown) ? 0.025 : 1;
    }
    this.gameSpeed += (targetSpeed - this.gameSpeed) / 22 * lag;
    this.gameSpeed = clamp(this.gameSpeed, 0, 1);

    const simAirDrag = 1 - (GP.airDrag * simSpeed);

    /* --- 指针追踪（scene 坐标 + 帧差 + 缩放力） --- */
    pointerScene.x = pointerScreen.x / this.viewScale - centerX;
    pointerScene.y = pointerScreen.y / this.viewScale - centerY;

    const forceMultiplier = 1 / (simSpeed * 0.75 + 0.25);
    const pointerDelta = { x: 0, y: 0 };
    const lastPointer = touchPoints[touchPoints.length - 1];
    if (pointerIsDown && lastPointer && !lastPointer.touchBreak) {
      pointerDelta.x = pointerScene.x - lastPointer.x;
      pointerDelta.y = pointerScene.y - lastPointer.y;
    }
    const pointerDeltaScaled = { x: pointerDelta.x * forceMultiplier, y: pointerDelta.y * forceMultiplier };
    const pointerSpeed = Math.hypot(pointerDelta.x, pointerDelta.y);
    const pointerSpeedScaled = pointerSpeed * forceMultiplier;

    /* 锤子视觉层喂入（不参与判定） */
    feedHammer(pointerScene.x, pointerScene.y, pointerSpeedScaled, pointerDelta.x || 1, dtReal);

    /* 划痕轨迹（对齐原作 touchPoints 生命周期） */
    touchPoints.forEach((p) => { p.life -= simTime; });
    if (pointerIsDown) {
      touchPoints.push({ x: pointerScene.x, y: pointerScene.y, life: touchPointLife });
    }
    while (touchPoints[0] && touchPoints[0].life <= 0) touchPoints.shift();

    /* 高速挥锤破空声（限频 180ms） */
    if (pointerSpeedScaled > 380 && performance.now() - _lastSwipeSound > 180) {
      _lastSwipeSound = performance.now();
      Audio2.play('swipe', { vol: 0.4 + Math.min(0.4, pointerSpeedScaled / 2400) });
    }

    /* --- 引导模式：暂停生成与命中，仅推进引导 --- */
    if (state.guideActive) {
      this.guide.update(dtReal);
      updateFx(dtReal, simSpeed);
      return;
    }

    /* --- 砖块生成（原作 spawnTime / spawnExtra 机制） --- */
    this.spawnTime -= simTime;
    if (this.spawnTime <= 0) {
      if (this.spawnExtra > 0) {
        this.spawnExtra--;
        this.spawnTime = this.spawnExtraDelay;
      } else {
        this.spawnTime = this._getSpawnDelay();
      }
      const target = getTarget();
      const spawnRadius = Math.min(centerX * 0.8, GP.maxSpawnX);
      target.x = Math.random() * spawnRadius * 2 - spawnRadius;
      target.y = centerY + GP.brickHitRadius;
      target.z = Math.random() * GP.brickRadius * 2 - GP.brickRadius;
      target.xD = Math.random() * (target.x * -2 / 120);
      target.yD = GP.spawnYD;
      targets.push(target);
    }

    /* --- 砖块模拟 + 命中判定（对齐原作 targetLoop） --- */
    const leftBound = -centerX + GP.brickRadius;
    const rightBound = centerX - GP.brickRadius;
    const ceiling = -centerY - 120;
    const boundDamping = GP.boundDamping;

    targetLoop:
    for (let i = targets.length - 1; i >= 0; i--) {
      const target = targets[i];
      target.x += target.xD * simSpeed;
      target.y += target.yD * simSpeed;

      if (target.y < ceiling) { target.y = ceiling; target.yD = 0; }
      if (target.x < leftBound) { target.x = leftBound; target.xD *= -boundDamping; }
      else if (target.x > rightBound) { target.x = rightBound; target.xD *= -boundDamping; }
      if (target.z < backboardZ) { target.z = backboardZ; target.zD *= -boundDamping; }

      target.yD += GP.gravity * simSpeed;
      target.rotateX += target.rotateXD * simSpeed;
      target.rotateY += target.rotateYD * simSpeed;
      target.rotateZ += target.rotateZD * simSpeed;
      target.transform();
      target.project();

      /* 出屏（坠地）：排位结束 / 休闲扣分（对齐原作） */
      if (target.projected.y > centerY + GP.brickHitRadius * 2) {
        targets.splice(i, 1);
        this._recycleTarget(target);
        if (isInGame()) {
          if (isCasualGame()) this.incrementScore(GP.scoreCasualMiss);
          else this.endGame();
        }
        continue;
      }

      /* 沿划动路径多点 hit-test（对齐原作 hitTestCount 算法） */
      const hitTestCount = Math.ceil(pointerSpeed / GP.brickRadius * 2);
      for (let ii = 1; ii <= hitTestCount; ii++) {
        const percent = 1 - (ii / hitTestCount);
        const hitX = pointerScene.x - pointerDelta.x * percent;
        const hitY = pointerScene.y - pointerDelta.y * percent;
        const distance = Math.hypot(hitX - target.projected.x, hitY - target.projected.y);

        if (distance <= GP.brickHitRadius) {
          if (!target.hit) {
            target.hit = true;
            target.xD += pointerDeltaScaled.x * GP.hitDampening;
            target.yD += pointerDeltaScaled.y * GP.hitDampening;
            target.rotateXD += pointerDeltaScaled.y * 0.001;
            target.rotateYD += pointerDeltaScaled.x * 0.001;

            const sparkSpeed = 7 + pointerSpeedScaled * 0.125;

            if (pointerSpeedScaled > GP.minPointerSpeed) {
              target.health--;
              this.incrementScore(GP.scoreBreak);
              hammerImpact();
              shockwave(hitX, hitY, GP.brickHitRadius);

              if (target.health <= 0) {
                /* --- 碎裂 --- */
                this.incrementBrickCount(1);
                createBurst(target, forceMultiplier, target._styleId);
                sparkBurst(hitX, hitY, 8, sparkSpeed);
                crumbBurst(hitX, hitY, forceMultiplier, [target.palette.face, target.palette.side, target.palette.mortar]);
                dustBurst(hitX, hitY, 9, 1 + forceMultiplier * 0.2);
                Audio2.playVar('brick_break');
                if (target.gold) {
                  /* 鎏金砖：慢动作 + 连补 2 块（对齐原作 wireframe 分支） */
                  this.slowmoRemaining = GP.slowmoDuration;
                  this.spawnTime = 0;
                  this.spawnExtra = 2;
                  Audio2.play('slowmo');
                }
                targets.splice(i, 1);
                this._recycleTarget(target);
                this._checkMilestones();
              } else {
                /* --- 受击未碎 --- */
                sparkBurst(hitX, hitY, 8, sparkSpeed);
                Audio2.playVar(target.iron ? 'brick_iron' : 'brick_crack');
                updateTargetHealth(target, 0);
              }
            } else {
              /* 慢划触碰（原作 +5）：判定与计分 1:1 对齐白名单，仅加强火花可见度；
               * 每局首次慢划时经钩子提示玩家——划速不足（阈值 60 scene/帧）是
               * "砖块打不碎"的最常见原因 */
              this.incrementScore(GP.scoreTouch);
              sparkBurst(hitX, hitY, 6, sparkSpeed + 2);
              Audio2.play('pop');
              if (!this._slowSwipeHinted) {
                this._slowSwipeHinted = true;
                this.hooks.onSlowSwipe && this.hooks.onSlowSwipe();
              }
            }
          }
          continue targetLoop;
        }
      }
      target.hit = false;
    }

    /* --- 碎片模拟（对齐原作 frag 循环） --- */
    const fragBackboardZ = backboardZ + GP.fragRadius;
    const fragLeftBound = -width, fragRightBound = width;
    for (let i = frags.length - 1; i >= 0; i--) {
      const frag = frags[i];
      frag.x += frag.xD * simSpeed;
      frag.y += frag.yD * simSpeed;
      frag.z += frag.zD * simSpeed;
      frag.xD *= simAirDrag; frag.yD *= simAirDrag; frag.zD *= simAirDrag;
      if (frag.y < ceiling) { frag.y = ceiling; frag.yD = 0; }
      if (frag.z < fragBackboardZ) { frag.z = fragBackboardZ; frag.zD *= -boundDamping; }
      frag.yD += GP.gravity * simSpeed;
      frag.rotateX += frag.rotateXD * simSpeed;
      frag.rotateY += frag.rotateYD * simSpeed;
      frag.rotateZ += frag.rotateZD * simSpeed;
      frag.transform();
      frag.project();
      if (
        frag.projected.y > centerY + GP.brickHitRadius ||
        frag.projected.x < fragLeftBound ||
        frag.projected.x > fragRightBound ||
        frag.z > cameraFadeEndZ
      ) {
        frags.splice(i, 1);
        this._recycleFrag(frag);
      }
    }

    /* --- 2D 特效 --- */
    updateFx(simTime, simSpeed);

    /* --- 里程碑横幅 --- */
    milestoneBanner(dtReal);
  }

  /** 里程碑解锁提示（局内一次性） */
  _checkMilestones() {
    const count = state.game.brickCount;
    const flags = [
      { n: GP.slowmoThreshold, key: 'mileGold' },
      { n: GP.strongThreshold, key: 'mileIron' },
      { n: GP.spinnerThreshold, key: 'mileSpin' },
    ];
    for (const f of flags) {
      if (count >= f.n && !this.milestonesShown.has(f.key)) {
        this.milestonesShown.add(f.key);
        milestoneBanner(t(f.key));
      }
    }
  }

  /* ================================ 渲染（对齐原作 draw 管线） ================================ */
  _draw(frameTime) {
    const g = this.ctx;
    const width = this.width, height = this.height;

    g.save();
    /* scene 坐标系：中心原点 + viewScale + DPR */
    const drawScale = this.dpr * this.viewScale;
    g.setTransform(drawScale, 0, 0, drawScale, 0, 0);
    g.translate(width / 2, height / 2);

    /* --- ① 场景背景（工地拆除主题） --- */
    drawScene(g, width, height, performance.now());

    /* --- ② 汇聚全部多边形 → 法线 → 深度排序 → 投影（原作管线） --- */
    const allVertices = [];
    const allPolys = [];
    const allShadowVertices = [];
    const allShadowPolys = [];
    for (const e of targets) {
      for (const p of e.polys) allPolys.push(p);
      for (const v of e.vertices) allVertices.push(v);
      for (const v of e.shadowVertices) allShadowVertices.push(v);
      for (const p of e.shadowPolys) allShadowPolys.push(p);
    }
    for (const e of frags) {
      for (const p of e.polys) allPolys.push(p);
      for (const v of e.vertices) allVertices.push(v);
      for (const v of e.shadowVertices) allShadowVertices.push(v);
      for (const p of e.shadowPolys) allShadowPolys.push(p);
    }

    for (const p of allPolys) computePolyNormal(p, 'normalWorld');
    for (const p of allPolys) computePolyDepth(p);
    allPolys.sort((a, b) => b.depth - a.depth);
    for (const v of allVertices) projectVertex(v);
    for (const p of allPolys) computePolyNormal(p, 'normalCamera');

    /* --- ③ 背板投影阴影（原作 shadow 变换） --- */
    transformVertices(allShadowVertices, allShadowVertices, 0, 0, 0, TAU / 8, 0, 0, 1, 1, 1);
    for (const p of allShadowPolys) computePolyNormal(p, 'normalWorld');
    const shadowDistanceMult = Math.hypot(1, 1);
    for (let i = 0; i < allShadowVertices.length; i++) {
      const distance = allVertices[i].z - backboardZ;
      allShadowVertices[i].z -= shadowDistanceMult * distance;
    }
    transformVertices(allShadowVertices, allShadowVertices, 0, 0, 0, -TAU / 8, 0, 0, 1, 1, 1);
    for (const v of allShadowVertices) projectVertex(v);

    /* 阴影绘制（暖黑） */
    g.fillStyle = 'rgba(28,20,14,0.5)';
    for (const p of allShadowPolys) {
      const vs = p.vertices;
      g.beginPath();
      g.moveTo(vs[vs.length - 1].x, vs[vs.length - 1].y);
      for (const v of vs) g.lineTo(v.x, v.y);
      g.closePath();
      g.fill();
    }

    /* 砖块/碎片面绘制（材质二次加工在 brickart 内完成） */
    g.lineJoin = 'bevel';
    for (const p of allPolys) {
      if (p.normalCamera.z < 0) continue;                 // 背面剔除（对齐原作）
      /* 相机淡出 */
      if (p.middle.z > cameraFadeStartZ) {
        p.entity.fadeAlpha = Math.max(0, 1 - (p.middle.z - cameraFadeStartZ) / cameraFadeRange);
      } else {
        p.entity.fadeAlpha = 1;
      }
      /* 面绘制：碎片走简化材质，整砖走完整材质（材质二次加工在 brickart 内） */
      if (p.entity.kind === 'frag') drawFragFace(g, p);
      else drawPolyFace(g, p);
    }

    /* --- ④ 2D 特效层（粉尘/渣渣/火花/冲击环） --- */
    drawFx(g);

    /* --- ⑤ 划痕拖尾（对齐原作 touch strokes，暖金能量线） --- */
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(255,214,140,0.55)';
    const touchPointCount = touchPoints.length;
    for (let i = 1; i < touchPointCount; i++) {
      const cur = touchPoints[i];
      const prev = touchPoints[i - 1];
      if (cur.touchBreak || prev.touchBreak) continue;
      const scale = cur.life / touchPointLife;
      g.lineWidth = scale * 7;
      g.beginPath();
      g.moveTo(prev.x, prev.y);
      g.lineTo(cur.x, cur.y);
      g.stroke();
    }

    /* --- ⑥ 大锤（指针本体） --- */
    drawHammer(g, frameTime);

    /* --- ⑦ 慢动作全屏滤镜 --- */
    if (this.slowmoRemaining > 0) {
      drawSlowmoOverlay(g, width, height, this.slowmoRemaining / GP.slowmoDuration);
    }

    /* --- ⑧ HUD / 菜单 / 引导 --- */
    drawHud(g, width, height, this.state_snapshot(), isInGame(), isMenuVisible(), this.slowmoRemaining / GP.slowmoDuration);
    if (isMenuVisible()) {
      drawMenus(g, width, height, this.state_snapshot());
    }
    if (state.guideActive) {
      this.guide.draw(g, width, height);
    }

    /* --- ⑨ 里程碑横幅（最上层） --- */
    drawBanner(g, width);

    g.restore();
  }
}

/** 指针全局抬起（endGame 时切断拖尾） */
function onPointerUpAll() {
  if (pointerIsDown) {
    pointerIsDown = false;
    hammerState.down = false;
    touchPoints.push({ touchBreak: true, life: touchPointLife });
  }
}
