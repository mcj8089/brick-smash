/**
 * ============================================================================
 * ui.js —— DOM UI 层（分享面板 / Toast）
 * ----------------------------------------------------------------------------
 * 菜单、结算按钮等画布内 UI 由 engine + art/uiart 直接绘制（与原作布局
 * 1:1 对齐）；DOM 层只承载无法画进画布的分享面板（9 平台宫格 + 昵称输入）
 * 与 Toast 提示。面板样式为 styles.css 定义的完整设计样式（水晶主题）。
 * ============================================================================
 */
import { GAME_CONFIG } from '../../config/game.config.js';
import { t } from '../../config/locales.js';
import { Share, PLATFORMS, ICON_PATHS } from '../core/share.js';
import { Audio2 } from '../core/audio.js';

class UI {
  constructor(game) {
    this.game = game;
    this.root = document.getElementById('ui-root');
    this._build();
  }

  /* ============================ 结构构建 ============================ */
  _build() {
    this.root.innerHTML = `
      <div class="dlg-wrap" id="dlg-share">
        <div class="dlg-panel">
          <div class="dlg-title" data-i18n="shareTitle"></div>
          <input class="nick-input" id="sh-nick" maxlength="20" />
          <div class="plat-grid" id="sh-grid"></div>
          <div class="dlg-btns odd"><button class="btn" data-close data-i18n="shareClose"></button></div>
        </div>
      </div>

      <div class="toast" id="toast"></div>
    `;

    /* 分享宫格 */
    const grid = this.root.querySelector('#sh-grid');
    grid.innerHTML = PLATFORMS.map((p) => `
      <div class="plat" data-pid="${p.id}" style="--pc:${p.color}">
        <svg viewBox="0 0 24 24"><path d="${ICON_PATHS[p.id]}"/></svg>
        <span>${p.name}</span>
      </div>`).join('');

    /* 本地化文字填充：UI 为动态构建，晚于启动时的 applyLocale，
     * 必须在此自行填充全部 data-i18n 文案，否则按钮/标题留空 */
    this.root.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = t(el.dataset.i18n);
    });
    const nick = this.root.querySelector('#sh-nick');
    nick.placeholder = t('shareNickname');

    this._wire();
  }

  /* ============================ 事件接线 ============================ */
  _wire() {
    const $ = (sel) => this.root.querySelector(sel);

    /* 关闭按钮 */
    this.root.querySelectorAll('[data-close]').forEach((b) => {
      b.addEventListener('click', () => {
        Audio2.play('copy');
        this.hide('dlg-share');
      });
    });

    /* 平台分享 */
    this.root.querySelectorAll('.plat').forEach((el) => {
      el.addEventListener('click', async () => {
        Audio2.play('share_pop');
        const nick = $('#sh-nick').value.trim();
        const pid = el.dataset.pid;
        const result = await Share.share(pid, nick);
        if (result === 'card') {
          const p = PLATFORMS.find((x) => x.id === pid);
          this.toast(t('shareCardTip', { p: p.name }));
        } else if (result === 'native') {
          /* 系统面板已调起，无需提示 */
        } else {
          this.toast(t('shareCopy'));
        }
      });
    });
  }

  /* ============================ 面板控制 ============================ */

  show(id) {
    const el = this.root.querySelector('#' + id);
    if (el) el.classList.add('show');
  }

  hide(id) {
    const el = this.root.querySelector('#' + id);
    if (el) el.classList.remove('show');
  }

  /** 分享面板（由画布菜单/结算按钮经 main.js 回调触发） */
  showShare() {
    this.show('dlg-share');
  }

  toast(msg) {
    const el = this.root.querySelector('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
  }
}

export { UI };
