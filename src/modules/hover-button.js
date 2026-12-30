/**
 * hover-button.js
 * Injects modern transparent frosted glass HD buttons exclusively over Instagram post tiles
 * and activates whenever the cursor hovers ANYWHERE on the image tile in the grid or feed.
 */

import { createElement, isLegitimatePostImage, findPostMediaContainer, findOverlayMount, isLegitimatePhotoPost } from '../utils/dom-helpers.js';

export class HoverButtonManager {
  /**
   * @param {Object} options
   * @param {(targetImg: HTMLImageElement, container: HTMLElement) => void} options.onTrigger
   * @param {() => Object} options.getSettings
   */
  constructor({ onTrigger, getSettings }) {
    this.onTrigger = onTrigger;
    this.getSettings = getSettings;
    this.tileToButtonMap = new Map();
    /** @type {WeakMap<HTMLElement, HTMLElement>} button -> area whose hover shows it */
    this.buttonHosts = new WeakMap();
    this.activeButton = null;

    this._initDelegatedHover();
  }

  /**
   * Returns the area whose hover shows a button: the feed post's media box or the whole grid tile.
   * This can be an ancestor of where the button is mounted (see findOverlayMount).
   *
   * @param {HTMLElement} btn
   * @returns {HTMLElement|null}
   */
  _getButtonHost(btn) {
    return btn ? this.buttonHosts.get(btn) || null : null;
  }

  /**
   * Centralized delegated hover detection ensuring the button appears
   * whenever the user hovers anywhere within a legitimate post grid tile or feed card.
   */
  _initDelegatedHover() {
    let hideTimer = null;

    document.addEventListener('pointerover', (e) => {
      const settings = this.getSettings ? this.getSettings() : { enabled: true };
      if (!settings.enabled) return;

      const target = e.target;
      if (!target || !target.closest) return;

      // Strictly match photo post grid links or post articles (never reels, hovercards, avatars, or dialogs)
      const tile = target.closest('a[href*="/p/"]') ||
                   target.closest('article');

      if (tile && !isLegitimatePhotoPost(tile)) return;

      let btn = tile ? this.tileToButtonMap.get(tile) : null;
      if (!btn) {
        const media = findPostMediaContainer(target);
        if (media) btn = this.tileToButtonMap.get(media);
      }

      // Only activate while the cursor is over the photo/media area the button lives in,
      // ignoring the post header (avatar/author/3-dot menu), caption, comments and action bar.
      // Instagram wraps the whole feed in a <section> and the media in [role="button"],
      // so ancestor-selector checks cannot tell those areas apart; containment can.
      const host = this._getButtonHost(btn);
      if (btn && host && !host.contains(target)) {
        if (this.activeButton === btn) {
          btn.classList.remove('immerse-visible');
          this.activeButton = null;
        }
        return;
      }

      if (btn) {
        if (hideTimer) {
          clearTimeout(hideTimer);
          hideTimer = null;
        }

        if (this.activeButton && this.activeButton !== btn) {
          this.activeButton.classList.remove('immerse-visible');
        }
        this.activeButton = btn;
        btn.classList.add('immerse-visible');
      }
    }, { passive: true });

    document.addEventListener('pointerout', (e) => {
      const target = e.target;
      if (!target || !target.closest) return;

      const tile = target.closest('a[href*="/p/"]') ||
                   target.closest('article');

      if (tile && this.tileToButtonMap.has(tile)) {
        const btn = this.tileToButtonMap.get(tile);
        const host = this._getButtonHost(btn) || tile;
        const related = e.relatedTarget;
        const isStillInMedia = !!related && host.contains(related);

        if (!isStillInMedia) {
          if (hideTimer) clearTimeout(hideTimer);
          hideTimer = setTimeout(() => {
            btn.classList.remove('immerse-visible');
            if (this.activeButton === btn) this.activeButton = null;
          }, 100);
        }
      }
    }, { passive: true });
  }

  /**
   * Attaches the hover trigger to a media tile.
   *
   * @param {HTMLImageElement} imgElement
   * @param {HTMLElement} container
   */
  attach(imgElement, container) {
    if (!imgElement || !isLegitimatePostImage(imgElement)) return;

    // Resolve the outermost interactive tile (must be a photo post link or article)
    const tile = imgElement.closest('a[href*="/p/"]') ||
                 imgElement.closest('article') ||
                 container;

    if (!tile || !isLegitimatePhotoPost(tile) || this.tileToButtonMap.has(tile)) return;

    // Position specifically inside the media/photo container, NOT over the article header/3-dot menu
    const mediaContainer = findPostMediaContainer(imgElement);

    // Mount into a block-level box: never into (or repositioning) an inline element such as the
    // profile grid's <a>, which would misplace the button and Instagram's own hover overlay.
    const mount = findOverlayMount(mediaContainer, imgElement);
    if (!mount) return;

    if (window.getComputedStyle(mount).position === 'static') {
      mount.style.position = 'relative';
    }

    // Build modern frosted glass button container
    const btnContainer = createElement('div', {
      className: 'immerse-hover-btn-container'
    });

    const btn = createElement('button', {
      className: 'immerse-hover-btn',
      attributes: {
        type: 'button',
        title: 'View in Fullscreen (Immerse)',
        'aria-label': 'View in Fullscreen'
      },
      innerHTML: `
        <svg viewBox="0 0 24 24" fill="none">
          <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        <span>HD</span>
      `
    });

    // Handle button activation
    btn.addEventListener('click', (e) => {
      const settings = this.getSettings ? this.getSettings() : { enabled: true };
      if (!settings.enabled) return;

      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      this.onTrigger(imgElement, tile);
    });

    btnContainer.appendChild(btn);
    this.buttonHosts.set(btn, mediaContainer);
    this.tileToButtonMap.set(tile, btn);
    if (mediaContainer !== tile) {
      this.tileToButtonMap.set(mediaContainer, btn);
    }

    mount.appendChild(btnContainer);
  }

  /**
   * Hides all active hover buttons immediately.
   */
  hideAll() {
    if (this.activeButton) {
      this.activeButton.classList.remove('immerse-visible');
      this.activeButton = null;
    }
  }
}
