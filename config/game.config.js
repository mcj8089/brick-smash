/**
 * ============================================================================
 * BRICK SMASH（大锤砸砖头）—— 全局游戏配置
 * ----------------------------------------------------------------------------
 * 集中管理：画布、核心玩法节奏（严格对齐参考原作「划屏砸方块」的物理与
 * 判定参数，白名单数值禁止改动）、美术主题色板、音频清单、调试开关。
 * 修改数值只需改这里，无需触碰游戏逻辑。
 * ============================================================================
 */
export const GAME_CONFIG = {

  /** 游戏标识与站点（分享/OG/域名锁共用） */
  meta: {
    id: 'brick-smash',
    title: 'Brick Smash',
    titleZh: '大锤砸砖头',
    site: 'pipygames.com',
    siteUrl: 'https://pipygames.com',
    version: '1.0.0',
  },

  /** 画布：全屏自适应（viewScale = h/1000 与原作一致，垂直物理手感 1:1） */
  canvas: {
    designHeight: 1000,      // 原作 viewScale 基准高度
    maxPixelRatio: 2.5,      // 高 DPR 保证清晰
  },

  /**
   * 玩法核心数值 —— 白名单：与参考原作 1:1 对齐，禁止改动。
   * 原作参数（js/index.js）：
   *   生成间隔 getSpawnDelay = max(1400 - 砖数*3.1, 550) ms
   *   里程碑：慢动作砖 10 块、铁甲砖 25 块、旋转砖 25 块、双倍铁甲 2000 分
   *   最小有效划速 minPointerSpeed=60；命中力度衰减 hitDampening=0.1
   *   空气阻力 airDrag=0.022；重力 gravity=0.3；火花阻力 airDragSpark=0.1
   *   砖块半径 targetRadius=40；命中半径 targetHitRadius=50；碎块半径 = 40/3
   *   相机距离 cameraDistance=900；背板 backboardZ=-400
   *   生成：x∈±min(centerX*0.8,450)，y=centerY+50，z∈±40，yD=-20
   *   边界反弹系数 0.4；天花板 = -centerY-120
   *   计分：碎砖 +10，慢划触碰 +5；-ranked 掉落即结束 / 休闲 -25 下限 0
   *   慢动作：时长 1500ms，碎慢动作砖后 0 间隔连补 2 块（spawnExtra）
   *   血量：普通 1 血 / 铁甲 3 血（余血显示金灰勾缝）
   *   旋转：正常 ±0.05，旋转砖 -0.25
   */
  gameplay: {
    spawnDelayMax: 1400,         // 初始生成间隔（ms）
    spawnDelayMin: 550,          // 生成间隔下限（ms）
    spawnDelayPerCube: 3.1,      // 每块砖缩减量
    doubleStrongEnableScore: 2000, // 双铁甲解锁分数
    slowmoThreshold: 10,         // 慢动作金砖解锁（砸碎块数）
    strongThreshold: 25,         // 铁甲砖解锁（砸碎块数）
    spinnerThreshold: 25,        // 旋转砖解锁（砸碎块数）
    slowmoChance: 0.5,  slowmoCd: 10000,  slowmoMax: 1,   // 慢动作砖生成器
    strongChance: 0.3,  strongCd: 12000,  strongMax: 1,   // 铁甲砖生成器
    spinnerChance: 0.1, spinnerCd: 10000, spinnerMax: 1,  // 旋转砖生成器
    minPointerSpeed: 60,         // 最小有效划速（scene 单位）
    hitDampening: 0.1,           // 命中冲量衰减
    airDrag: 0.022,              // 砖块/碎渣空气阻力
    airDragSpark: 0.1,           // 火花/粉尘空气阻力
    gravity: 0.3,                // 重力
    brickRadius: 40,             // 砖块基准半径（渲染与命中）
    brickHitRadius: 50,          // 命中半径
    fragRadius: 40 / 3,          // 碎块基准半径
    cameraDistance: 900,         // 3D 相机距离（透视强度）
    backboardZ: -400,            // 背景墙 z
    maxSpawnX: 450,              // 生成横向范围上限
    spawnYD: -20,                // 生成初速
    boundDamping: 0.4,           // 边界反弹
    slowmoDuration: 1500,        // 慢动作时长（ms）
    slowmoSpeedDown: 0.075,      // 慢动作按住时速度
    slowmoSpeedUp: 0.3,          // 慢动作松开时速度
    touchPointLife: 120,         // 划痕存留（ms）
    scoreBreak: 10,              // 碎砖得分
    scoreTouch: 5,               // 慢划触碰得分
    scoreCasualMiss: -25,        // 休闲模式漏砖扣分
  },

  /**
   * 锤子手感（新增视觉层，不改变原作判定白名单）：
   * 锤子跟随指针渲染，划速越快挥锤角度越大，命中瞬间下劈回弹。
   */
  hammer: {
    swingLerp: 0.28,             // 挥锤角度跟随速度的平滑
    maxSwing: 1.15,              // 最大挥动幅度（rad）
    speedRef: 900,               // 满挥速度参考值
    impactFrames: 130,           // 命中下劈动画时长（ms）
    impactKick: 0.5,             // 命中时额外下劈角（rad）
  },

  /** 工地拆除主题色板（暖砂黄昏 × 青灰钢构，全新原创配色） */
  theme: {
    sky: [['#2b3550', 0], ['#4a3a5e', 0.4], ['#8a5462', 0.72], ['#d98a52', 1]],
    wall: ['#8a6a52', '#6e503c', '#54402f'],   // 砖墙主体三阶
    wallDark: 'rgba(30,20,14,0.55)',
    beam: ['#8a5a30', '#6a4222', '#4a2c16'],   // 木梁
    steel: ['#9aa8b8', '#5a6878', '#36424e'],  // 钢架
    dust: 'rgba(232,200,160,0.16)',
    bricks: {
      terra: { face: '#c4593a', top: '#e07a52', side: '#8f3a22', mortar: '#d9c1a3' },
      slate: { face: '#4f7a9e', top: '#6f9ec2', side: '#32536e', mortar: '#c4d4de' },
      sand:  { face: '#d9a45a', top: '#f0c078', side: '#a8763a', mortar: '#f2e0c0' },
      iron:  { face: '#8a4a5e', top: '#a86278', side: '#5e2f40', mortar: '#e8c8d4' }, // 铁甲砖（3血）
      gold:  { face: '#e8b840', top: '#ffd96a', side: '#b0821e', mortar: '#fff0c0' }, // 慢动作金砖
    },
    ui: {
      panel: '#3a2c22', panelEdge: '#8a6a42', panelDark: '#241a12',
      title: '#ffd25a', titleEdge: '#7a3a1a', titleShadow: 'rgba(20,10,4,0.6)',
      btnBody: ['#ffd25a', '#f0a83a', '#c07818'], btnEdge: '#6a3a10', btnBottom: '#7a4212',
      btnBody2: ['#a8d8e8', '#68a8c8', '#38789c'], btnEdge2: '#1c4258', btnBottom2: '#245068',
      accent: '#ffcf6a', danger: '#ff7a6a',
      text: '#f8e8c8', textLight: '#ffffff',
    },
  },

  /** 音频清单：文件名 => {vol 音量, loop 是否循环, music 是否 BGM}（全部原创合成） */
  audio: {
    brick_break: { vol: 1.0 },   // 砖头碎裂（脆裂 + 渣渣散落）
    brick_crack: { vol: 0.85 },  // 命中未碎（闷裂声）
    brick_iron:  { vol: 0.9 },   // 铁甲砖被敲（金属闷响）
    swipe:       { vol: 0.5 },   // 高速挥锤破空声
    slowmo:      { vol: 0.9 },   // 金砖触发时停
    pop:         { vol: 0.55 },  // 慢划触碰轻响
    click:       { vol: 0.7 },   // 按钮
    ui_hover:    { vol: 0.25 },
    share_pop:   { vol: 0.7 },
    copy:        { vol: 0.6 },
    game_over:   { vol: 1.0 },   // 结算
    record:      { vol: 1.0 },   // 新纪录
    bgm_menu:    { music: true, vol: 0.4, loop: true },
    bgm_play:    { music: true, vol: 0.42, loop: true },
  },

  /** 调试开关 */
  debug: {
    skipSplash: false,       // 跳过开屏（自动化测试用）
    showFps: false,
  },
};
