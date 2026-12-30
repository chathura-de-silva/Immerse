/**
 * content.js
 * Main entry point for the Immerse Instagram extension.
 * Connects MediaDetector, HoverButtonManager, ViewerOverlay, GallerySequencer, and SettingsStore.
 */

import { settingsStore } from './modules/settings-store.js';
import { ViewerOverlay } from './modules/viewer-overlay.js';
import { HoverButtonManager } from './modules/hover-button.js';
import { MediaDetector } from './modules/media-detector.js';
import { GallerySequencer } from './modules/gallery-sequencer.js';

class ImmerseApp {
  constructor() {
    this.overlay = null;
    this.hoverButtons = null;
    this.mediaDetector = null;
    this.sequencer = null;
    this.initialized = false;
  }

  async init() {
    if (this.initialized) return;

    // Load user preferences
    const settings = await settingsStore.init();

    // Instantiate Gallery Sequencer for post and carousel slide organization
    this.sequencer = new GallerySequencer();

    // Instantiate Lightbox Overlay with infinite feed loading hook and close callback
    this.overlay = new ViewerOverlay({
      ...settings,
      onLoadMore: () => this.handleLoadMore(),
      onClose: () => this.handleClose()
    });

    // Instantiate Hover Button Manager
    this.hoverButtons = new HoverButtonManager({
      onTrigger: (img, container) => this.handleTrigger(img, container),
      getSettings: () => settingsStore.get()
    });

    // Instantiate Media Detector
    this.mediaDetector = new MediaDetector({
      onMediaFound: (img, container) => {
        const currentSettings = settingsStore.get();
        if (currentSettings.enabled) {
          this.hoverButtons.attach(img, container);

          // If overlay is open, synchronize newly loaded posts into the active gallery
          if (this.overlay?.isOpen) {
            const updatedPosts = this.sequencer.syncSequence(this.mediaDetector.getMediaEntries());
            this.overlay.updatePosts(updatedPosts);
          }
        }
      }
    });

    // Listen for preference changes from popup
    settingsStore.subscribe((newSettings) => {
      this.handleSettingsChange(newSettings);
    });

    // Listen for extension messages (popup / background)
    if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
      chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
        if (message.type === 'GET_STATUS') {
          sendResponse({
            active: true,
            settings: settingsStore.get(),
            overlayOpen: this.overlay?.isOpen || false,
            totalPosts: this.sequencer?.length || 0
          });
        } else if (message.type === 'SETTINGS_CHANGED') {
          for (const [k, v] of Object.entries(message.settings || {})) {
            settingsStore.set(k, v);
          }
          this.handleSettingsChange(settingsStore.get());
          sendResponse({ success: true });
        }
        return true;
      });
    }

    // Start observing DOM if enabled
    if (settings.enabled) {
      this.mediaDetector.start();
    }

    // Detect Instagram SPA navigations (pushState / replaceState / popstate / URL polling)
    // and reset accumulated state when the user switches between contexts (profile grid ↔ feed).
    // Without this, images from the previous context bleed into the new one.
    this._lastNavContext = this._getPageContext();
    this._handleNavigation = () => this._onSpaNavigation();

    // Intercept history.pushState and history.replaceState to catch all client-side navigations
    const origPushState = history.pushState.bind(history);
    history.pushState = (...args) => {
      origPushState(...args);
      this._handleNavigation();
    };

    const origReplaceState = history.replaceState.bind(history);
    history.replaceState = (...args) => {
      origReplaceState(...args);
      this._handleNavigation();
    };

    window.addEventListener('popstate', this._handleNavigation);

    // Fallback URL checker in case Instagram mutates URL via internal router
    setInterval(() => {
      const currentContext = this._getPageContext();
      if (currentContext !== this._lastNavContext) {
        this._handleNavigation();
      }
    }, 400);

    this.initialized = true;
    console.log('[Immerse] Instagram High-Resolution Extension loaded.');
  }

  /**
   * Classifies the current Instagram page context based on the URL pathname.
   *
   * @returns {string} E.g. 'feed', 'profile:@username', or 'other'
   */
  _getPageContext() {
    const path = window.location.pathname.replace(/\/+$/, '') || '/';
    if (path === '/' || path.startsWith('/feed')) return 'feed';
    
    // Explicit non-feed pages like explore, direct, reels
    if (path.startsWith('/explore')) return 'explore';
    if (path.startsWith('/direct')) return 'direct';
    if (path.startsWith('/reels')) return 'reels';

    // Profiles: /username or /username/saved, /username/tagged
    const parts = path.split('/').filter(Boolean);
    if (parts.length > 0 && !['p', 'reel', 'tv', 'stories'].includes(parts[0])) {
      return `profile:${parts[0]}`;
    }

    return path;
  }

  /**
   * Called on every SPA navigation. Resets accumulated media/sequencer state
   * whenever the user switches between feed and profile (or vice versa), so
   * images from the previous context never show up in the new gallery.
   */
  _onSpaNavigation() {
    const newContext = this._getPageContext();
    if (newContext !== this._lastNavContext) {
      console.log(`[Immerse] Context switched: ${this._lastNavContext} → ${newContext}. Resetting gallery state.`);
      this._lastNavContext = newContext;

      // Close overlay if it happens to be open during navigation
      if (this.overlay?.isOpen) {
        this.overlay.close();
      }

      // Purge stale cross-context entries immediately
      this.mediaDetector?.reset();
      this.sequencer?.reset();
    }

    // Always re-scan freshly mounted DOM after a navigation (Instagram SPA)
    const currentSettings = settingsStore.get();
    if (currentSettings.enabled) {
      // Brief delay so Instagram can render the new page's DOM nodes
      setTimeout(() => {
        this.mediaDetector?.scan(document.body);
      }, 300);
    }
  }

  /**
   * Handles opening the fullscreen overlay with the synchronized grid posts.
   *
   * @param {HTMLImageElement} targetImg
   * @param {HTMLElement} container
   */
  handleTrigger(targetImg, container) {
    const settings = settingsStore.get();
    if (!settings.enabled) return;

    // Check if the page context shifted without an intercepted navigation
    const currentContext = this._getPageContext();
    if (currentContext !== this._lastNavContext) {
      this._lastNavContext = currentContext;
      this.mediaDetector?.reset();
      this.sequencer?.reset();
    }

    // Keep overlay settings in sync with current storage
    if (this.overlay) {
      this.overlay.updateSettings(settings);
    }

    // Preserve the user's current scroll position so we can restore it on close
    this.savedScrollY = window.scrollY;

    // Re-scan current document to ensure currently visible items are detected
    if (this.mediaDetector) {
      this.mediaDetector.scan(document.body);
    }

    // Synchronize all legitimate grid posts currently in DOM
    const posts = this.sequencer.syncSequence(this.mediaDetector.getMediaEntries());

    if (posts.length > 0) {
      const { postIndex, slideIndex } = this.sequencer.findLocation(targetImg, container);
      this.overlay.open(posts, postIndex, slideIndex);
    } else {
      // Fallback for single post
      const items = this.mediaDetector.resolvePostMediaItems(targetImg, container);
      this.overlay.open([{ id: 'post-0', tile: container, slides: items }], 0, 0);
    }
  }

  /**
   * Restores user's scroll position when overlay closes, preventing feed jumps.
   */
  handleClose() {
    if (typeof this.savedScrollY === 'number') {
      window.scrollTo({ top: this.savedScrollY, behavior: 'instant' });
    }
  }

  handleSettingsChange(newSettings) {
    const current = settingsStore.get();
    const merged = { ...current, ...newSettings };

    if (merged.enabled) {
      this.mediaDetector.start();
    } else {
      this.mediaDetector.stop();
      if (this.overlay?.isOpen) {
        this.overlay.close();
      }
      this.hoverButtons.hideAll();
    }

    // Forward updated settings directly to overlay
    if (this.overlay) {
      this.overlay.updateSettings(merged);
    }
  }

  /**
   * Safely nudges Instagram's native feed/grid infinite scroll to load the next batch of posts
   * without jumping violently to the bottom of the page or causing virtual list disruptions.
   */
  handleLoadMore() {
    if (this._isLoadingMore) return;
    this._isLoadingMore = true;

    // Gently nudge scroll down by 1.5 viewports
    const scrollStep = Math.round(window.innerHeight * 1.5);
    window.scrollBy({ top: scrollStep, behavior: 'smooth' });
    window.dispatchEvent(new Event('scroll', { bubbles: true }));

    const scrollEl = document.scrollingElement || document.documentElement || document.body;
    if (scrollEl) {
      scrollEl.dispatchEvent(new Event('scroll', { bubbles: true }));
    }

    const mainEl = document.querySelector('main') || document.querySelector('div[role="main"]');
    if (mainEl && mainEl.scrollHeight > mainEl.clientHeight) {
      mainEl.scrollBy({ top: scrollStep, behavior: 'smooth' });
      mainEl.dispatchEvent(new Event('scroll', { bubbles: true }));
    }

    // Responsive cooldown prevents excessive scroll spam
    setTimeout(() => {
      this._isLoadingMore = false;
    }, 700);
  }
}

// Initialize on document ready
const app = new ImmerseApp();
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => app.init());
} else {
  app.init();
}
