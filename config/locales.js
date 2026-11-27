/**
 * ============================================================================
 * BRICK SMASH —— 多语言文案
 * ----------------------------------------------------------------------------
 * 支持英文（默认）/ 中文双语，通过配置参数切换：
 *   · 默认语言由 DEFAULT_LANG 控制（不显示语言切换按钮）；
 *   · URL 参数 ?lang=zh 可临时覆盖（便于本地验证）。
 * 同一页面只渲染一种语言的文案，绝不混排。
 * ============================================================================
 */

/** 默认语言（正式站点固定英文） */
export const DEFAULT_LANG = 'en';

export const LOCALES = {

  /* ================================ 英文 ================================ */
  en: {
    /* --- 开屏 --- */
    splashSiteTip: 'Best free games, every week',
    splashLoading: 'LOADING',
    splashTapToStart: 'TAP TO START',

    /* --- 画布 UI --- */
    logoSub: 'DEMOLITION YARD SMASH',
    menuPlay: 'PLAY',
    menuCasual: 'CASUAL',
    menuShare: 'SHARE',
    menuBest: 'BEST',
    getReady: 'SWIPE TO SMASH!',
    overTitle: 'GAME OVER',
    panelScore: 'SCORE',
    panelBest: 'BEST',
    newBadge: 'NEW',
    btnOk: 'OK',
    btnRestart: 'SMASH AGAIN',
    btnMenu: 'MENU',
    hudScore: 'SCORE',
    hudSmashed: 'BRICKS SMASHED',
    casualSmashed: 'BRICKS SMASHED',
    pauseTip: 'PAUSED',
    resumeBtn: 'RESUME',
    tutSwipe: 'Swipe fast across the bricks!',
    slowSwipeTip: 'Too slow! Swipe FAST to smash the brick',
    tutGold: 'Golden brick = slow motion!',
    tutIron: 'Armored bricks take 3 hits!',

    /* --- 里程碑 --- */
    mileGold: 'GOLDEN BRICK UNLOCKED!',
    mileIron: 'ARMORED BRICKS INCOMING!',
    mileSpin: 'SPINNING BRICKS!',

    /* --- 分享 --- */
    shareTitle: 'SHARE THE FUN',
    shareNickname: 'Your nickname (optional)',
    shareText: '@{name} invite you to play Brick Smash — swing the hammer and wreck the yard!',
    shareTextNoName: 'Come play Brick Smash — swing the hammer and wreck the yard!',
    shareCopy: 'Link copied! Open the app and paste it',
    shareCardTip: 'Card saved! Open {p} app and post it with the link.',
    shareClose: 'CLOSE',

    /* --- 通用 --- */
    miscNewRecord: 'NEW RECORD!',
    miscLoading: 'Loading',
  },

  /* ================================ 中文 ================================ */
  zh: {
    /* --- 开屏 --- */
    splashSiteTip: '每周精品免费小游戏',
    splashLoading: '加载中',
    splashTapToStart: '点击开始',

    /* --- 画布 UI --- */
    logoSub: '工地拆迁狂欢',
    menuPlay: '开始游戏',
    menuCasual: '休闲模式',
    menuShare: '分享',
    menuBest: '最高分',
    getReady: '划动砸砖！',
    overTitle: '游戏结束',
    panelScore: '得分',
    panelBest: '最高分',
    newBadge: '新纪录',
    btnOk: '好的',
    btnRestart: '再砸一局',
    btnMenu: '返回菜单',
    hudScore: '得分',
    hudSmashed: '已砸碎',
    casualSmashed: '已砸碎',
    pauseTip: '暂停中',
    resumeBtn: '继续游戏',
    tutSwipe: '快速划过砖块砸碎它们！',
    slowSwipeTip: '划速不够！快速挥击才能砸碎砖块',
    tutGold: '鎏金砖触发慢动作！',
    tutIron: '铁甲砖要敲三下！',

    /* --- 里程碑 --- */
    mileGold: '鎏金砖解锁！',
    mileIron: '铁甲砖来袭！',
    mileSpin: '旋转砖登场！',

    /* --- 分享 --- */
    shareTitle: '分享快乐',
    shareNickname: '你的昵称（可选）',
    shareText: '@{name} 邀请你来玩大锤砸砖头，抡起大锤拆遍工地！',
    shareTextNoName: '快来大锤砸砖头，抡起大锤拆遍工地！',
    shareCopy: '链接已复制！打开对应 App 粘贴发布',
    shareCardTip: '卡片已保存！打开 {p} 发布并粘贴链接。',
    shareClose: '关闭',

    /* --- 通用 --- */
    miscNewRecord: '新纪录！',
    miscLoading: '加载中',
  },
};

/* -------------------------------------------------------------------------- */
/* 语言状态与查询 API                                                           */
/* -------------------------------------------------------------------------- */
let _lang = DEFAULT_LANG;

/** 初始化语言：URL ?lang= 参数 > 默认配置（仅允许 en/zh） */
export function initLocale(urlParam) {
  const q = (urlParam || '').toLowerCase();
  if (q === 'zh' || q === 'zh-cn' || q === 'zh-hans') _lang = 'zh';
  else if (q === 'en') _lang = 'en';
  else _lang = DEFAULT_LANG;
  return _lang;
}

/** 当前语言代码 */
export function getLang() { return _lang; }

/** 是否中文 */
export function isZh() { return _lang === 'zh'; }

/** 文案查询：t('menuPlay')；支持 t('shareText', { name: 'Tom' }) 占位符替换 */
export function t(key, params) {
  const pack = LOCALES[_lang] || LOCALES.en;
  let s = pack[key] != null ? pack[key] : (LOCALES.en[key] != null ? LOCALES.en[key] : key);
  if (params && typeof s === 'string') {
    for (const k in params) s = s.split('{' + k + '}').join(params[k]);
  }
  return s;
}
