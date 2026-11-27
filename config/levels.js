/**
 * ============================================================================
 * BRICK SMASH —— 难度阶梯 / 里程碑配置
 * ----------------------------------------------------------------------------
 * 本作为无尽街机玩法（对齐原作），不设离散关卡；levels.js 承载：
 *  ① 砸碎块数里程碑 → 战局节奏与特殊砖种解锁表（与 game.config 白名单一致，
 *     仅作集中展示，引擎读取此表驱动引导文案与 HUD 里程碑提示）；
 *  ② 引导教学分步脚本（首次进入对局时播放）。
 * ============================================================================
 */
export const LEVELS = [
  {
    id: 'warmup',
    smashNeeded: 0,
    nameEn: 'WARM UP',
    nameZh: '热身工段',
    tipEn: 'Swipe fast across the bricks to smash them!',
    tipZh: '快速划过砖块，把它们砸个粉碎！',
  },
  {
    id: 'golden',
    smashNeeded: 10,
    nameEn: 'GOLDEN BRICK',
    nameZh: '鎏金砖块',
    tipEn: 'Golden bricks trigger slow-motion — smash more in one swipe!',
    tipZh: '鎏金砖触发慢动作——趁机多砸几块！',
  },
  {
    id: 'armored',
    smashNeeded: 25,
    nameEn: 'ARMORED BRICK',
    nameZh: '铁甲砖块',
    tipEn: 'Armored bricks take 3 hits — hit them harder!',
    tipZh: '铁甲砖要敲 3 次——用力砸！',
  },
  {
    id: 'spin',
    smashNeeded: 25,
    nameEn: 'SPINNING BRICK',
    nameZh: '旋转砖块',
    tipEn: 'Spinning bricks whirl across the yard!',
    tipZh: '旋转砖会在工地里飞旋！',
  },
  {
    id: 'master',
    smashNeeded: 100,
    nameEn: 'DEMOLITION MASTER',
    nameZh: '拆迁大师',
    tipEn: 'Keep the yard clean — never let a brick drop!',
    tipZh: '保持工地整洁——别让任何砖块落地！',
  },
];

/** 首次引导分步脚本（guide.js 消费；动画均为设计化完整造型） */
export const GUIDE_STEPS = [
  {
    id: 'swipe',
    holdMs: 3400,
    textEn: 'SWIPE FAST TO SMASH!',
    textZh: '快速划动，砸碎砖块！',
    demo: 'swipe',   // 锤子横扫砖块 → 砖块碎裂粒子演示
  },
  {
    id: 'gold',
    holdMs: 3200,
    textEn: 'GOLDEN BRICK = SLOW MOTION',
    textZh: '砸碎鎏金砖，触发慢动作！',
    demo: 'gold',    // 金砖发光 → 时间变慢的涟漪演示
  },
  {
    id: 'armored',
    holdMs: 3200,
    textEn: 'ARMORED BRICKS NEED 3 HITS',
    textZh: '铁甲砖要连续敲 3 下！',
    demo: 'armor',   // 铁甲砖受击震颤 → 勾缝剥落演示
  },
];
