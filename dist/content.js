(() => {
  // src/modules/settings-store.js
  var DEFAULT_SETTINGS = Object.freeze({
    enabled: true,
    showResolutionBadge: false,
    showPostInfo: true,
    wheelZoom: true,
    transitionStyle: "parallax",
    // 'parallax' | 'flat'
    autoMaxRes: true
  });
  var SettingsStore = class {
    constructor() {
      this.cache = { ...DEFAULT_SETTINGS };
      this.listeners = /* @__PURE__ */ new Set();
      this.initialized = false;
    }
    /**
     * Initializes the settings store by loading values from storage and listening for changes.
     * @returns {Promise<typeof DEFAULT_SETTINGS>}
     */
    async init() {
      if (this.initialized) return this.cache;
      try {
        if (typeof chrome !== "undefined" && chrome.storage) {
          const storageArea = chrome.storage.sync || chrome.storage.local;
          const stored = await storageArea.get(DEFAULT_SETTINGS);
          this.cache = { ...DEFAULT_SETTINGS, ...stored };
          chrome.storage.onChanged.addListener((changes, areaName) => {
            if (areaName === "sync" || areaName === "local") {
              for (const [key, change] of Object.entries(changes)) {
                if (key in this.cache) {
                  this.cache[key] = change.newValue;
                }
              }
              this._notify(this.cache);
            }
          });
        }
      } catch (err) {
        console.warn("[Immerse] Failed to load settings from chrome.storage:", err);
      }
      this.initialized = true;
      return this.cache;
    }
    /**
     * Returns current settings.
     * @returns {typeof DEFAULT_SETTINGS}
     */
    get() {
      return { ...this.cache };
    }
    /**
     * Updates a specific setting.
     * @param {string} key
     * @param {*} value
     * @returns {Promise<void>}
     */
    async set(key, value) {
      this.cache[key] = value;
      try {
        if (typeof chrome !== "undefined" && chrome.storage) {
          const storageArea = chrome.storage.sync || chrome.storage.local;
          await storageArea.set({ [key]: value });
        }
      } catch (err) {
        console.warn("[Immerse] Failed to save setting:", key, err);
      }
      this._notify(this.cache);
    }
    /**
     * Subscribes to settings updates.
     * @param {(settings: typeof DEFAULT_SETTINGS) => void} callback
     * @returns {() => void} Unsubscribe function
     */
    subscribe(callback) {
      this.listeners.add(callback);
      return () => this.listeners.delete(callback);
    }
    _notify(updatedSettings) {
      for (const listener of this.listeners) {
        try {
          listener(updatedSettings);
        } catch (e) {
          console.error("[Immerse] Error in settings listener:", e);
        }
      }
    }
  };
  var settingsStore = new SettingsStore();

  // src/utils/dom-helpers.js
  function createElement(tag, options = {}) {
    const el = document.createElement(tag);
    if (options.className) el.className = options.className;
    if (options.id) el.id = options.id;
    if (options.textContent) el.textContent = options.textContent;
    if (options.innerHTML) el.innerHTML = options.innerHTML;
    if (options.attributes) {
      for (const [key, value] of Object.entries(options.attributes)) {
        el.setAttribute(key, value);
      }
    }
    if (options.dataset) {
      for (const [key, value] of Object.entries(options.dataset)) {
        el.dataset[key] = value;
      }
    }
    if (options.style) {
      Object.assign(el.style, options.style);
    }
    if (options.events) {
      for (const [evt, handler] of Object.entries(options.events)) {
        el.addEventListener(evt, handler);
      }
    }
    if (options.children && Array.isArray(options.children)) {
      for (const child of options.children) {
        if (child) el.appendChild(child);
      }
    }
    return el;
  }
  function isLegitimatePhotoPost(container) {
    if (!container) return false;
    if (container.matches && (container.matches('a[href*="/reel"], a[href*="/reels"], a[href*="/tv/"]') || container.querySelector('a[href*="/reel"], a[href*="/reels"], a[href*="/tv/"]'))) {
      return false;
    }
    if (container.querySelector && container.querySelector("video")) {
      return false;
    }
    if (container.querySelector && container.querySelector(
      'video, [aria-label*="Audio" i], [aria-label*="mute" i], [aria-label*="unmute" i], [aria-label*="sound" i], [aria-label*="volume" i], [aria-label*="Play" i], [aria-label*="Pause" i], [aria-label*="Reel" i], [aria-label*="Clip" i], [aria-label*="Video" i]'
    )) {
      return false;
    }
    if (container.querySelector && container.querySelector('a[href*="l.instagram.com"], a[href*="/ads/"], a[href*="about/ads"]')) {
      return false;
    }
    if (container.querySelector && container.querySelector('[aria-label*="Sponsored" i], [aria-label*="Paid partnership" i]')) {
      return false;
    }
    const header = container.querySelector ? container.querySelector("header") : null;
    const headerText = (header ? header.innerText || header.textContent : "") || "";
    if (/\b(Sponsored|Paid partnership)\b/i.test(headerText)) {
      return false;
    }
    const topText = (container.innerText || container.textContent || "").slice(0, 800);
    if (/\b(Sponsored|Paid partnership)\b/i.test(topText)) {
      return false;
    }
    const adCtaRegex = /\b(Learn More|Shop Now|Install Now|Sign Up|Book Now|Apply Now|Get Offer|Order Now|Contact Us|Watch More|Subscribe|Send Message|Download|Listen Now|Play Game|Use App|Get Quote|Get Showtimes|Check Availability|Claim Offer|Open link)\b/i;
    const buttons = container.querySelectorAll ? container.querySelectorAll('button, div[role="button"], a') : [];
    for (const b of buttons) {
      const bText = b.innerText || b.textContent || "";
      if (adCtaRegex.test(bText)) {
        return false;
      }
    }
    return true;
  }
  function isLegitimatePostImage(img) {
    if (!img || img.tagName !== "IMG") return false;
    const src = img.currentSrc || img.src || "";
    if (!src) return false;
    if (!src.includes("cdninstagram") && !src.includes("fbcdn") && !src.includes("instagram")) {
      return false;
    }
    const alt = (img.alt || "").toLowerCase();
    if (alt.includes("profile picture") || alt.includes("avatar") || alt.includes("story")) {
      return false;
    }
    if (/\b(video|reel|clip)\b/i.test(alt)) {
      return false;
    }
    if (img.closest('header, nav, aside, div[role="tooltip"], div[role="menu"]')) {
      return false;
    }
    const w = img.naturalWidth || img.width || 0;
    const h = img.naturalHeight || img.height || 0;
    if (w > 0 && w < 160 || h > 0 && h < 160) {
      return false;
    }
    if (img.closest('a[href*="/reel"], a[href*="/reels"], a[href*="/tv/"]')) {
      return false;
    }
    const postLink = img.closest('a[href*="/p/"], article');
    if (!postLink || !isLegitimatePhotoPost(postLink)) {
      return false;
    }
    return true;
  }
  function findClosestPost(element) {
    if (!element) return null;
    const post = element.closest('a[href*="/p/"]') || element.closest("article") || element.closest('div[role="dialog"] a[href*="/p/"]');
    if (!post || !isLegitimatePhotoPost(post)) return null;
    return post;
  }
  function findPostImages(postContainer) {
    if (!postContainer) return [];
    const imgs = Array.from(postContainer.querySelectorAll("img[src], img[srcset]"));
    return imgs.filter(isLegitimatePostImage);
  }
  function findPostMediaContainer(element) {
    if (!element) return typeof document !== "undefined" ? document.body : null;
    const article = element.closest ? element.closest("article") : null;
    if (article) {
      let curr = element;
      let mediaBox = element.parentElement || element;
      while (curr && curr.parentElement && curr.parentElement !== article && curr.parentElement !== (typeof document !== "undefined" ? document.body : null)) {
        const parent = curr.parentElement;
        const hasHeaderOrMenu = parent.querySelector ? parent.querySelector(
          'header, svg[aria-label*="More" i], button[aria-label*="More" i], [aria-label*="Options" i]'
        ) : null;
        const hasActions = parent.querySelector ? parent.querySelector(
          'section, svg[aria-label*="Like" i], svg[aria-label*="Comment" i], svg[aria-label*="Share" i]'
        ) : null;
        if (hasHeaderOrMenu || hasActions) {
          break;
        }
        mediaBox = parent;
        curr = parent;
      }
      return mediaBox;
    }
    const postLink = element.closest ? element.closest('a[href*="/p/"]') : null;
    if (postLink && (!postLink.querySelector || !postLink.querySelector('header, svg[aria-label*="More" i]'))) {
      return postLink;
    }
    return element.parentElement || element;
  }
  function isInlineDisplay(display) {
    return !display || display.startsWith("inline") || display === "contents";
  }
  function findOverlayMount(container, img, getStyle = (el) => window.getComputedStyle(el)) {
    if (!container) return null;
    if (!isInlineDisplay(getStyle(container).display)) return container;
    let positioned = null;
    let block = null;
    for (let el = img ? img.parentElement : null; el && el !== container; el = el.parentElement) {
      const style = getStyle(el);
      if (isInlineDisplay(style.display)) continue;
      block = el;
      if (style.position !== "static") positioned = el;
    }
    return positioned || block;
  }
  function findNativeCarouselNextButton(postContainer) {
    if (!postContainer) return null;
    const labelMatches = postContainer.querySelectorAll(
      'button[aria-label*="Next" i], button[aria-label*="next" i], button[aria-label*="Suivant" i], button[aria-label*="Weiter" i], button[aria-label*="Siguiente" i], button[aria-label*="Avanti" i], button[aria-label*="Pr\xF3ximo" i], div[role="button"][aria-label*="Next" i]'
    );
    if (labelMatches.length > 0) {
      return labelMatches[labelMatches.length - 1];
    }
    const buttons = Array.from(postContainer.querySelectorAll('button, div[role="button"]'));
    for (const btn of buttons) {
      if (btn.closest("header, section, form")) continue;
      const svg = btn.querySelector("svg");
      if (!svg) continue;
      const svgLabel = (svg.getAttribute("aria-label") || "").toLowerCase();
      if (svgLabel.includes("next") || svgLabel.includes("chevron")) {
        return btn;
      }
      const polyline = svg.querySelector("polyline");
      if (polyline) {
        const rect = btn.getBoundingClientRect();
        const postRect = postContainer.getBoundingClientRect();
        if (rect.left > postRect.left + postRect.width * 0.5) {
          return btn;
        }
      }
    }
    return null;
  }
  function findNativeCarouselPrevButton(postContainer) {
    if (!postContainer) return null;
    const labelMatches = postContainer.querySelectorAll(
      'button[aria-label*="Previous" i], button[aria-label*="prev" i], button[aria-label*="Pr\xE9c\xE9dent" i], button[aria-label*="Zur\xFCck" i], button[aria-label*="Anterior" i], button[aria-label*="Precedente" i], div[role="button"][aria-label*="Previous" i]'
    );
    if (labelMatches.length > 0) {
      return labelMatches[0];
    }
    const buttons = Array.from(postContainer.querySelectorAll('button, div[role="button"]'));
    for (const btn of buttons) {
      if (btn.closest("header, section, form")) continue;
      const svg = btn.querySelector("svg");
      if (!svg) continue;
      const svgLabel = (svg.getAttribute("aria-label") || "").toLowerCase();
      if (svgLabel.includes("prev") || svgLabel.includes("back")) {
        return btn;
      }
      const polyline = svg.querySelector("polyline");
      if (polyline) {
        const rect = btn.getBoundingClientRect();
        const postRect = postContainer.getBoundingClientRect();
        if (rect.left < postRect.left + postRect.width * 0.5) {
          return btn;
        }
      }
    }
    return null;
  }
  function getCarouselSlideIndex(img, postContainer) {
    const li = img && img.closest ? img.closest("li") : null;
    if (!li || !li.parentElement || li.parentElement.tagName !== "UL") return -1;
    if (postContainer && postContainer.contains && !postContainer.contains(li)) return -1;
    const transform = li.style && li.style.transform || "";
    const match = transform.match(/translateX\((-?\d+(?:\.\d+)?)px\)/);
    const width = li.offsetWidth || 0;
    if (!match || width < 50) return -1;
    return Math.round(parseFloat(match[1]) / width);
  }
  function findCarouselDots(postContainer) {
    if (!postContainer || !postContainer.querySelector) return [];
    const active = postContainer.querySelector('[aria-current="step"]');
    if (!active || !active.parentElement) return [];
    return Array.from(active.parentElement.children);
  }
  function getActiveCarouselIndex(postContainer) {
    return findCarouselDots(postContainer).findIndex((dot) => dot.getAttribute && dot.getAttribute("aria-current") === "step");
  }
  function isFeedContext(element) {
    if (typeof window === "undefined") {
      if (element && element.matches && element.matches('a[href*="/p/"]') && element.tagName !== "ARTICLE" && !element.closest?.("article")) {
        return false;
      }
      return true;
    }
    if (window.location && (window.location.pathname === "/" || window.location.pathname.startsWith("/feed"))) {
      return true;
    }
    if (element) {
      return element.tagName === "ARTICLE" || element.closest && !!element.closest("article");
    }
    return false;
  }
  function isCarouselPost(postContainer) {
    if (!postContainer) return false;
    if (!isFeedContext(postContainer)) return false;
    if (findCarouselDots(postContainer).length > 1) return true;
    const imgs = findPostImages(postContainer);
    if (imgs.length > 1) return true;
    if (findNativeCarouselNextButton(postContainer) || findNativeCarouselPrevButton(postContainer)) {
      return true;
    }
    const text = postContainer.innerText || postContainer.textContent || "";
    if (/\b\d+\s*[/of]\s*\d+\b/i.test(text.slice(0, 300))) {
      return true;
    }
    return false;
  }
  function getEstimatedSlideCount(postContainer) {
    if (!postContainer) return 1;
    if (!isFeedContext(postContainer)) return 1;
    const dots = findCarouselDots(postContainer);
    if (dots.length > 1) return dots.length;
    const text = postContainer.innerText || postContainer.textContent || "";
    const match = text.slice(0, 300).match(/\b\d+\s*[/of]\s*(\d+)\b/i);
    if (match) {
      const total = parseInt(match[1], 10);
      if (total >= 2 && total <= 20) return total;
    }
    const allDivs = Array.from(postContainer.querySelectorAll("div"));
    for (const div of allDivs) {
      const children = Array.from(div.children);
      if (children.length >= 2 && children.length <= 15) {
        const firstChild = children[0];
        const style = typeof window !== "undefined" && window.getComputedStyle ? window.getComputedStyle(firstChild) : null;
        if (style) {
          const w = parseFloat(style.width);
          const h = parseFloat(style.height);
          if (w > 0 && w <= 16 && h > 0 && h <= 16) {
            return children.length;
          }
        }
      }
    }
    const imgs = findPostImages(postContainer);
    return Math.max(1, imgs.length);
  }

  // src/utils/srcset-parser.js
  function parseSrcset(srcset) {
    if (!srcset || typeof srcset !== "string") {
      return [];
    }
    const trimmed = srcset.trim();
    if (!trimmed) {
      return [];
    }
    const candidateRegex = /(?:^|,)\s*([^\s]+)\s*(?:([0-9.]+)w|([0-9.]+)x)?/g;
    const candidates = [];
    let match;
    while ((match = candidateRegex.exec(trimmed)) !== null) {
      const rawUrl = match[1];
      if (!rawUrl) continue;
      const widthDesc = match[2] ? parseFloat(match[2]) : 0;
      const densityDesc = match[3] ? parseFloat(match[3]) : 0;
      let effectiveWidth = widthDesc;
      if (!effectiveWidth && densityDesc) {
        effectiveWidth = Math.round(densityDesc * 640);
      }
      if (!effectiveWidth) {
        effectiveWidth = extractWidthFromUrl(rawUrl);
      }
      candidates.push({
        url: rawUrl,
        width: effectiveWidth,
        density: densityDesc || 1
      });
    }
    candidates.sort((a, b) => b.width - a.width);
    return candidates;
  }
  function extractWidthFromUrl(url) {
    if (!url || typeof url !== "string") return 0;
    const match = url.match(/[sp]?(\d{3,4})x(\d{3,4})/i) || url.match(/c\d+\.\d+\.(\d{3,4})\.(\d{3,4})/i) || url.match(/[_\-/](\d{3,4})w/i);
    if (match) {
      return parseInt(match[1], 10);
    }
    return 0;
  }
  function extractFromReactFiber(element) {
    if (!element || typeof element !== "object") return null;
    let curr = element;
    for (let depth = 0; depth < 5 && curr; depth++) {
      const propsKey = Object.keys(curr).find((k) => k.startsWith("__reactProps$"));
      if (propsKey && curr[propsKey]) {
        const match = searchMediaProps(curr[propsKey], 0);
        if (match) return match;
      }
      const fiberKey = Object.keys(curr).find((k) => k.startsWith("__reactFiber$") || k.startsWith("__reactInternalInstance$"));
      if (fiberKey && curr[fiberKey]) {
        let fiber = curr[fiberKey];
        for (let fDepth = 0; fDepth < 8 && fiber; fDepth++) {
          const match = searchMediaProps(fiber.memoizedProps, 0) || searchMediaProps(fiber.pendingProps, 0);
          if (match) return match;
          fiber = fiber.return;
        }
      }
      curr = curr.parentElement;
    }
    return null;
  }
  function searchMediaProps(obj, depth = 0) {
    if (!obj || typeof obj !== "object" || depth > 4) return null;
    if (obj.image_versions2?.candidates && Array.isArray(obj.image_versions2.candidates)) {
      const sorted = [...obj.image_versions2.candidates].sort((a, b) => (b.width || 0) - (a.width || 0));
      if (sorted[0]?.url) {
        return {
          url: sorted[0].url,
          width: sorted[0].width || 1080,
          height: sorted[0].height || 1080
        };
      }
    }
    if (obj.display_resources && Array.isArray(obj.display_resources)) {
      const sorted = [...obj.display_resources].sort((a, b) => (b.config_width || 0) - (a.config_width || 0));
      if (sorted[0]?.src) {
        return {
          url: sorted[0].src,
          width: sorted[0].config_width || 1080,
          height: sorted[0].config_height || 1080
        };
      }
    }
    if (typeof obj.display_url === "string" && obj.display_url.startsWith("http")) {
      return {
        url: obj.display_url,
        width: obj.dimensions?.width || 1080,
        height: obj.dimensions?.height || 1080
      };
    }
    const interestingKeys = ["post", "media", "item", "carousel_media", "node"];
    for (const key of interestingKeys) {
      if (obj[key]) {
        const match = searchMediaProps(obj[key], depth + 1);
        if (match) return match;
      }
    }
    return null;
  }
  function getResolutionCandidates(imgElement) {
    if (!imgElement) return [];
    const candidates = [];
    const seenUrls = /* @__PURE__ */ new Set();
    try {
      const fiberCandidate = extractFromReactFiber(imgElement);
      if (fiberCandidate?.url && !seenUrls.has(fiberCandidate.url)) {
        seenUrls.add(fiberCandidate.url);
        candidates.push({
          url: fiberCandidate.url,
          width: fiberCandidate.width || 1080
        });
      }
    } catch {
    }
    const srcset = (typeof imgElement.getAttribute === "function" ? imgElement.getAttribute("srcset") : imgElement.srcset) || "";
    const parsed = parseSrcset(srcset);
    for (const item of parsed) {
      if (item.url && !seenUrls.has(item.url)) {
        seenUrls.add(item.url);
        candidates.push({
          url: item.url,
          width: item.width || 640
        });
      }
    }
    const fallbackUrl = imgElement.currentSrc || imgElement.src || "";
    if (fallbackUrl && !seenUrls.has(fallbackUrl)) {
      seenUrls.add(fallbackUrl);
      candidates.push({
        url: fallbackUrl,
        width: extractWidthFromUrl(fallbackUrl) || 640
      });
    }
    candidates.sort((a, b) => b.width - a.width);
    return candidates;
  }
  function getHighestResolutionUrl(imgElement) {
    const candidates = getResolutionCandidates(imgElement);
    return candidates.length > 0 ? candidates[0].url : imgElement?.currentSrc || imgElement?.src || "";
  }

  // src/modules/viewer/zoom-pan.js
  var ZoomPanController = class {
    constructor(overlay) {
      this.overlay = overlay;
      this.scale = 1;
      this.panX = 0;
      this.panY = 0;
      this._targetScale = 1;
      this._targetPanX = 0;
      this._targetPanY = 0;
      this._zoomRafId = null;
      this.isDragging = false;
      this.startX = 0;
      this.startY = 0;
      this.minScale = 0.5;
      this.maxScale = 6;
      this.handleWheel = this.handleWheel.bind(this);
      this.handleMouseDown = this.handleMouseDown.bind(this);
      this.handleMouseMove = this.handleMouseMove.bind(this);
      this.handleMouseUp = this.handleMouseUp.bind(this);
      this.handleDblClick = this.handleDblClick.bind(this);
    }
    resetZoomState() {
      if (this._zoomRafId) {
        cancelAnimationFrame(this._zoomRafId);
        this._zoomRafId = null;
      }
      this.scale = 1;
      this.panX = 0;
      this.panY = 0;
      this._targetScale = 1;
      this._targetPanX = 0;
      this._targetPanY = 0;
      const dom = this.overlay.dom;
      if (dom?.zoomResetBtn) {
        dom.zoomResetBtn.textContent = "100%";
      }
      if (dom?.stage) {
        dom.stage.classList.remove("immerse-can-pan", "immerse-is-panning");
      }
    }
    resetTransform() {
      this.resetZoomState();
      this._applyTransform(true);
    }
    _applyTransform(smooth = false) {
      const dom = this.overlay.dom;
      if (!dom?.img) return;
      if (smooth) {
        dom.img.style.transition = "transform 0.22s cubic-bezier(0.2, 0, 0, 1), opacity 0.28s var(--immerse-smooth)";
      } else {
        dom.img.style.transition = "opacity 0.28s var(--immerse-smooth)";
      }
      dom.img.style.transform = `translate3d(${this.panX}px, ${this.panY}px, 0) scale(${this.scale})`;
      if (dom.zoomResetBtn) {
        dom.zoomResetBtn.textContent = `${Math.round(this.scale * 100)}%`;
      }
      if (this.scale > 1.05) {
        dom.stage.classList.add("immerse-can-pan");
      } else {
        dom.stage.classList.remove("immerse-can-pan", "immerse-is-panning");
      }
    }
    handleWheel(e) {
      if (!this.overlay.isOpen) return;
      e.preventDefault();
      e.stopPropagation();
      if (this.overlay.options.wheelZoom === false) return;
      let delta = -e.deltaY;
      if (e.deltaMode === 1) {
        delta *= 32;
      } else if (e.deltaMode === 2) {
        delta *= 300;
      }
      delta = Math.max(-140, Math.min(140, delta));
      const zoomFactor = Math.exp(delta * 2e-3);
      const newTargetScale = Math.max(this.minScale, Math.min(this.maxScale, this._targetScale * zoomFactor));
      if (Math.abs(newTargetScale - this._targetScale) < 1e-4) return;
      const rect = this.overlay.dom.stage.getBoundingClientRect();
      const mouseX = e.clientX - (rect.left + rect.width / 2);
      const mouseY = e.clientY - (rect.top + rect.height / 2);
      const ratio = newTargetScale / this._targetScale;
      let newTargetPanX = mouseX - (mouseX - this._targetPanX) * ratio;
      let newTargetPanY = mouseY - (mouseY - this._targetPanY) * ratio;
      if (newTargetScale <= 1) {
        newTargetPanX = 0;
        newTargetPanY = 0;
      }
      this._targetScale = newTargetScale;
      this._targetPanX = newTargetPanX;
      this._targetPanY = newTargetPanY;
      this._startZoomRaf();
    }
    _startZoomRaf() {
      if (this._zoomRafId) return;
      const tick = () => {
        const ease = 0.28;
        const diffScale = this._targetScale - this.scale;
        const diffPanX = this._targetPanX - this.panX;
        const diffPanY = this._targetPanY - this.panY;
        if (Math.abs(diffScale) < 1e-3 && Math.abs(diffPanX) < 0.2 && Math.abs(diffPanY) < 0.2) {
          this.scale = this._targetScale;
          this.panX = this._targetPanX;
          this.panY = this._targetPanY;
          this._applyTransform(false);
          this._zoomRafId = null;
          return;
        }
        this.scale += diffScale * ease;
        this.panX += diffPanX * ease;
        this.panY += diffPanY * ease;
        this._applyTransform(false);
        this._zoomRafId = requestAnimationFrame(tick);
      };
      this._zoomRafId = requestAnimationFrame(tick);
    }
    handleMouseDown(e) {
      if (!this.overlay.isOpen || e.button !== 0) return;
      if (this.scale <= 1) return;
      if (this._zoomRafId) {
        cancelAnimationFrame(this._zoomRafId);
        this._zoomRafId = null;
      }
      this._targetScale = this.scale;
      this._targetPanX = this.panX;
      this._targetPanY = this.panY;
      this.isDragging = true;
      this.startX = e.clientX - this.panX;
      this.startY = e.clientY - this.panY;
      this.overlay.dom.stage.classList.add("immerse-is-panning");
      e.preventDefault();
    }
    handleMouseMove(e) {
      if (!this.isDragging) return;
      this.panX = e.clientX - this.startX;
      this.panY = e.clientY - this.startY;
      this._targetPanX = this.panX;
      this._targetPanY = this.panY;
      this._applyTransform(false);
    }
    handleMouseUp() {
      if (this.isDragging) {
        this.isDragging = false;
        this.overlay.dom?.stage.classList.remove("immerse-is-panning");
      }
    }
    handleDblClick(e) {
      if (!this.overlay.isOpen) return;
      if (this._zoomRafId) {
        cancelAnimationFrame(this._zoomRafId);
        this._zoomRafId = null;
      }
      const dom = this.overlay.dom;
      const isImageTarget = e.target === dom?.shield || e.target === dom?.img || e.target === dom?.imgWrapper;
      if (!isImageTarget) return;
      if (Date.now() - this.overlay.nav.lastNavTime < 350) return;
      e.preventDefault();
      if (this.scale > 1.1) {
        this.resetTransform();
      } else {
        this.scale = 2.5;
        const rect = dom.stage.getBoundingClientRect();
        const mouseX = e.clientX - (rect.left + rect.width / 2);
        const mouseY = e.clientY - (rect.top + rect.height / 2);
        this.panX = -mouseX * 1.5;
        this.panY = -mouseY * 1.5;
        this._targetScale = this.scale;
        this._targetPanX = this.panX;
        this._targetPanY = this.panY;
        this._applyTransform(true);
      }
    }
    zoomIn() {
      if (this._zoomRafId) {
        cancelAnimationFrame(this._zoomRafId);
        this._zoomRafId = null;
      }
      this.scale = Math.min(this.maxScale, this.scale * 1.25);
      this._targetScale = this.scale;
      this._targetPanX = this.panX;
      this._targetPanY = this.panY;
      this._applyTransform(true);
    }
    zoomOut() {
      if (this._zoomRafId) {
        cancelAnimationFrame(this._zoomRafId);
        this._zoomRafId = null;
      }
      this.scale = Math.max(this.minScale, this.scale / 1.25);
      if (this.scale <= 1) {
        this.panX = 0;
        this.panY = 0;
      }
      this._targetScale = this.scale;
      this._targetPanX = this.panX;
      this._targetPanY = this.panY;
      this._applyTransform(true);
    }
  };

  // src/modules/viewer/events.js
  var EventsController = class {
    constructor(overlay) {
      this.overlay = overlay;
      this.idleTimer = null;
      this.cursorTimer = null;
      this.handleKeyDown = this.handleKeyDown.bind(this);
      this.handleRootMouseMove = this.handleRootMouseMove.bind(this);
      this.handleRootPointerDown = this.handleRootPointerDown.bind(this);
      this.handleFullscreenChange = this.handleFullscreenChange.bind(this);
    }
    setup() {
      const { dom, zoom } = this.overlay;
      document.addEventListener("keydown", this.handleKeyDown, true);
      document.addEventListener("mousemove", zoom.handleMouseMove);
      document.addEventListener("mouseup", zoom.handleMouseUp);
      dom.root.addEventListener("mousemove", this.handleRootMouseMove);
      dom.root.addEventListener("pointerdown", this.handleRootPointerDown);
      document.addEventListener("fullscreenchange", this.handleFullscreenChange);
      this.resetIdleTimer();
      this.wakeCursor();
      this.enterNativeFullscreen();
      this.updateFullscreenButtonState();
    }
    cleanup() {
      const { dom, zoom } = this.overlay;
      document.removeEventListener("keydown", this.handleKeyDown, true);
      document.removeEventListener("mousemove", zoom.handleMouseMove);
      document.removeEventListener("mouseup", zoom.handleMouseUp);
      document.removeEventListener("fullscreenchange", this.handleFullscreenChange);
      if (this.idleTimer) {
        clearTimeout(this.idleTimer);
        this.idleTimer = null;
      }
      if (this.cursorTimer) {
        clearTimeout(this.cursorTimer);
        this.cursorTimer = null;
      }
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {
        });
      }
    }
    handleKeyDown(e) {
      if (!this.overlay.isOpen) return;
      if ((e.ctrlKey || e.metaKey) && (e.key === "s" || e.key === "S" || e.key === "c" || e.key === "C")) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      const isArrowNav = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "j", "J", "l", "L", "[", "]"].includes(e.key);
      if (!isArrowNav) {
        this.resetIdleTimer();
      }
      switch (e.key) {
        case "Escape":
          e.preventDefault();
          e.stopPropagation();
          this.overlay.close();
          break;
        // Primary Navigation (Posts in Grid)
        case "ArrowRight":
        case "l":
        case "L":
          e.preventDefault();
          this.overlay.nav.nextPost();
          break;
        case "ArrowLeft":
        case "j":
        case "J":
          e.preventDefault();
          this.overlay.nav.prevPost();
          break;
        // Secondary Navigation (Carousel Slides of Current Post)
        case "ArrowDown":
        case "]":
          e.preventDefault();
          this.overlay.nav.nextSlide();
          break;
        case "ArrowUp":
        case "[":
          e.preventDefault();
          this.overlay.nav.prevSlide();
          break;
        case "f":
        case "F":
          e.preventDefault();
          this.toggleNativeFullscreen();
          break;
        case "v":
        case "V":
          e.preventDefault();
          this.overlay.nav.openPostOnInstagram();
          break;
        case "0":
          e.preventDefault();
          this.overlay.zoom.resetTransform();
          break;
        case "+":
        case "=":
          e.preventDefault();
          this.overlay.zoom.zoomIn();
          break;
        case "-":
        case "_":
          e.preventDefault();
          this.overlay.zoom.zoomOut();
          break;
      }
    }
    isCursorInsideImage(e) {
      const { dom, isOpen, zoom } = this.overlay;
      if (!dom?.img || !isOpen) return false;
      if (e.target?.closest?.(".immerse-header, .immerse-nav-btn, .immerse-carousel-controller, .immerse-btn")) {
        return false;
      }
      const edgeMarginX = 55;
      const edgeMarginY = 50;
      const isNearScreenEdge = e.clientY <= edgeMarginY || e.clientY >= window.innerHeight - edgeMarginY || e.clientX <= edgeMarginX || e.clientX >= window.innerWidth - edgeMarginX;
      if (isNearScreenEdge) {
        return false;
      }
      const activeImg = dom.img.style.opacity !== "0" || !dom.imgPrev?.src ? dom.img : dom.imgPrev;
      const rect = activeImg.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return false;
      return e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;
    }
    handleRootMouseMove(e) {
      if (!this.overlay.isOpen) return;
      this.wakeCursor();
      if (this.isCursorInsideImage(e)) {
        return;
      }
      this.resetIdleTimer();
    }
    handleRootPointerDown(e) {
      if (!this.overlay.isOpen) return;
      this.wakeCursor();
      if (this.isCursorInsideImage(e)) {
        return;
      }
      this.resetIdleTimer();
    }
    wakeCursor() {
      const { dom, isOpen, zoom } = this.overlay;
      if (!dom?.root) return;
      dom.root.classList.remove("immerse-cursor-hidden");
      if (this.cursorTimer) clearTimeout(this.cursorTimer);
      this.cursorTimer = setTimeout(() => {
        if (isOpen && !zoom.isDragging) {
          dom.root.classList.add("immerse-cursor-hidden");
        }
      }, 2800);
    }
    resetIdleTimer() {
      const { dom, isOpen, zoom } = this.overlay;
      if (!dom?.root) return;
      dom.root.classList.remove("immerse-controls-hidden");
      if (this.idleTimer) clearTimeout(this.idleTimer);
      this.idleTimer = setTimeout(() => {
        if (isOpen && !zoom.isDragging) {
          dom.root.classList.add("immerse-controls-hidden");
        }
      }, 3200);
    }
    enterNativeFullscreen() {
      const { dom } = this.overlay;
      if (!document.fullscreenElement && dom?.root?.requestFullscreen) {
        dom.root.requestFullscreen().catch(() => {
        });
      }
    }
    updateFullscreenButtonState() {
      const { dom } = this.overlay;
      if (!dom?.fullscreenBtn) return;
      const isFs = !!document.fullscreenElement;
      if (isFs) {
        dom.fullscreenBtn.title = "Back to Browser View (F)";
        dom.fullscreenBtn.setAttribute("aria-label", "Back to Browser View");
        dom.fullscreenBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3"/></svg>';
      } else {
        dom.fullscreenBtn.title = "Enter Fullscreen (F)";
        dom.fullscreenBtn.setAttribute("aria-label", "Enter Fullscreen");
        dom.fullscreenBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>';
      }
    }
    handleFullscreenChange() {
      this.updateFullscreenButtonState();
    }
    toggleNativeFullscreen() {
      const { dom } = this.overlay;
      if (!document.fullscreenElement) {
        if (dom?.root?.requestFullscreen) {
          dom.root.requestFullscreen().catch(() => {
          });
        }
      } else {
        if (document.exitFullscreen) {
          document.exitFullscreen().catch(() => {
          });
        }
      }
    }
  };

  // src/utils/slide-collector.js
  function mergeSlides(slides, images, postContainer) {
    let added = false;
    for (const img of images) {
      const url = getHighestResolutionUrl(img);
      if (!url || slides.some((s) => s && s.url === url)) continue;
      const slide = {
        url,
        width: img.naturalWidth || 1080,
        height: img.naturalHeight || 1080,
        element: img
      };
      const index = getCarouselSlideIndex(img, postContainer);
      if (index >= 0) {
        if (slides[index]) continue;
        slides[index] = slide;
      } else {
        slides.push(slide);
      }
      added = true;
    }
    return added;
  }
  function countSlides(slides) {
    return slides ? slides.filter(Boolean).length : 0;
  }

  // src/utils/post-info.js
  var PROFILE_PATH = /^\/([A-Za-z0-9._]+)\/$/;
  var RESERVED_PATHS = /* @__PURE__ */ new Set(["explore", "reels", "reel", "stories", "direct", "accounts", "p", "tv"]);
  function getProfileUsername(link) {
    const match = (link.getAttribute("href") || "").match(PROFILE_PATH);
    if (!match || RESERVED_PATHS.has(match[1].toLowerCase())) return null;
    return match[1];
  }
  function isAfter(reference, node) {
    return !!(reference.compareDocumentPosition(node) & 4);
  }
  function getCaptionText(element) {
    const copy = element.cloneNode(true);
    copy.querySelectorAll('button, [role="button"]').forEach((el) => el.remove());
    return (copy.textContent || "").replace(/\s+/g, " ").trim();
  }
  function findCaption(article, username) {
    const likeIcon = article.querySelector('svg[aria-label="Like"], svg[aria-label="Unlike"]');
    if (!likeIcon) return "";
    const authorLink = Array.from(article.querySelectorAll(`a[href="/${username}/"]`)).find((link) => isAfter(likeIcon, link));
    if (!authorLink) return "";
    let row = authorLink.parentElement;
    for (let depth = 0; row && row !== article && depth < 6; depth++) {
      if (row.contains(likeIcon)) break;
      const caption = Array.from(row.querySelectorAll('span[dir="auto"]')).find((span) => isAfter(authorLink, span) && !authorLink.contains(span) && !span.closest("a"));
      if (caption) return getCaptionText(caption);
      row = row.parentElement;
    }
    return "";
  }
  function extractPostInfo(tile) {
    if (!tile || tile.tagName !== "ARTICLE" || !tile.querySelectorAll) return null;
    let username = null;
    for (const link of tile.querySelectorAll("a[href]")) {
      username = getProfileUsername(link);
      if (username) break;
    }
    if (!username) return null;
    const avatars = Array.from(tile.querySelectorAll('img[alt$="profile picture"]'));
    const avatar = avatars.find((img) => img.alt.startsWith(`${username}'s`)) || avatars[0];
    const time = tile.querySelector("time[datetime]");
    return {
      username,
      avatarUrl: avatar ? avatar.currentSrc || avatar.src || void 0 : void 0,
      timeText: time ? (time.textContent || "").trim() || void 0 : void 0,
      dateTime: time ? time.getAttribute("datetime") || void 0 : void 0,
      dateTitle: time ? time.getAttribute("title") || void 0 : void 0,
      caption: findCaption(tile, username) || void 0
    };
  }

  // src/modules/viewer/navigation.js
  var NavigationController = class {
    constructor(overlay) {
      this.overlay = overlay;
      this.posts = [];
      this.currentPostIndex = 0;
      this.currentSlideIndex = 0;
      this.pendingNavigation = null;
      this.navPollInterval = null;
      this.loadMoreRetryInterval = null;
      this.activeLoadingImg = null;
      this.navDirection = 1;
      this.isTransitioning = false;
      this.isLoading = false;
      this.lastNavTime = 0;
      this.transitionTimeout = null;
      this.spinnerTimeout = null;
      this.waitingTimeout = null;
    }
    updatePosts(newPosts) {
      if (!newPosts || newPosts.length === 0) return;
      const activePost = this.posts[this.currentPostIndex];
      if (activePost) {
        const newActiveIdx = newPosts.findIndex((p) => p.id === activePost.id || p.tile && p.tile === activePost.tile);
        if (newActiveIdx !== -1) {
          this.currentPostIndex = newActiveIdx;
        }
      }
      this.posts = newPosts;
      if (this.pendingNavigation && this.pendingNavigation.type === "post") {
        const nextTargetIdx = this.pendingNavigation.fromPostIndex + 1;
        if (this.posts.length > nextTargetIdx) {
          this.pendingNavigation = null;
          if (this.waitingTimeout) {
            clearTimeout(this.waitingTimeout);
            this.waitingTimeout = null;
          }
          if (this.loadMoreRetryInterval) {
            clearInterval(this.loadMoreRetryInterval);
            this.loadMoreRetryInterval = null;
          }
          this.overlay.dom.spinner.classList.remove("immerse-spinner-visible");
          this.goToPost(nextTargetIdx, 0);
          return;
        }
      }
      this._updateHeaderCounter();
      const curr = this.posts[this.currentPostIndex];
      if (curr) {
        this._updateCarouselControls(curr);
      }
    }
    _syncPostSlides(post) {
      if (!post || !post.tile) return;
      if (!isFeedContext(post.tile)) {
        post.isCarousel = false;
        post.totalSlides = 1;
        return;
      }
      mergeSlides(post.slides, findPostImages(post.tile), post.tile);
      if (!post.isCarousel) {
        post.isCarousel = countSlides(post.slides) > 1 || isCarouselPost(post.tile);
      }
      const estCount = getEstimatedSlideCount(post.tile);
      post.totalSlides = Math.max(post.totalSlides || 0, estCount, post.slides.length);
    }
    loadCurrent() {
      const post = this.posts[this.currentPostIndex];
      if (!post || !post.slides || post.slides.length === 0) return;
      this.completeTransitionImmediately();
      if (this.spinnerTimeout) {
        clearTimeout(this.spinnerTimeout);
        this.spinnerTimeout = null;
      }
      this._syncPostSlides(post);
      const lastSlideIndex = Math.max(post.totalSlides || 0, post.slides.length) - 1;
      this.currentSlideIndex = Math.max(0, Math.min(this.currentSlideIndex, lastSlideIndex));
      const slide = post.slides[this.currentSlideIndex];
      if (!slide) {
        this._requestNativeSlide(post, this.currentSlideIndex);
        return;
      }
      if (this.currentPostIndex >= this.posts.length - 1 && this.overlay.onLoadMore) {
        this.overlay.onLoadMore();
      }
      this.overlay.zoom.resetZoomState();
      this._updateHeaderCounter();
      this._updateCarouselControls(post);
      if (post.tile?.isConnected) {
        post.info = extractPostInfo(post.tile) || post.info;
      }
      this.overlay.renderPostInfo(post);
      if (this.overlay.dom.img.src === slide.url && this.overlay.dom.img.style.opacity === "1") {
        this._preloadAdjacent();
        return;
      }
      const targetPostIndex = this.currentPostIndex;
      const targetSlideIndex = this.currentSlideIndex;
      this.isLoading = true;
      this.spinnerTimeout = setTimeout(() => {
        if (this.isLoading && this.currentPostIndex === targetPostIndex && this.currentSlideIndex === targetSlideIndex) {
          this.overlay.dom.spinner.classList.add("immerse-spinner-visible");
          if (this.overlay.options.showResolutionBadge) {
            this.overlay._updateBadgeText("Just a moment...");
          }
        }
      }, 80);
      if (this.activeLoadingImg) {
        this.activeLoadingImg.onload = null;
        this.activeLoadingImg.onerror = null;
        this.activeLoadingImg = null;
      }
      const tempImg = new Image();
      this.activeLoadingImg = tempImg;
      const onReady = async () => {
        if (this.currentPostIndex !== targetPostIndex || this.currentSlideIndex !== targetSlideIndex) return;
        if (this.spinnerTimeout) {
          clearTimeout(this.spinnerTimeout);
          this.spinnerTimeout = null;
        }
        this.isLoading = false;
        this.activeLoadingImg = null;
        this.overlay.dom.spinner.classList.remove("immerse-spinner-visible");
        if (tempImg.decode) {
          await tempImg.decode().catch(() => {
          });
        }
        if (this.currentPostIndex !== targetPostIndex || this.currentSlideIndex !== targetSlideIndex) return;
        const dom = this.overlay.dom;
        const prevUrl = dom.img.src && dom.img.style.opacity !== "0" && dom.img.style.display !== "none" ? dom.img.src : null;
        const hasPrev = !!prevUrl;
        const dir = this.navDirection || 1;
        const isFlat = this.overlay.options.transitionStyle === "flat" || this.overlay.options.transitionStyle === "slide";
        if (hasPrev) {
          this.isTransitioning = true;
          dom.imgPrev.src = prevUrl;
          dom.imgPrev.style.display = "block";
          dom.imgPrev.style.transition = "none";
          dom.imgPrev.style.transform = "translate3d(0, 0, 0)";
          dom.imgPrev.style.filter = "none";
          dom.imgPrev.style.opacity = "1";
          dom.imgPrev.style.zIndex = "1";
          dom.img.src = slide.url;
          const viewWidth = Math.max(window.innerWidth || 0, document.documentElement?.clientWidth || 0, 1920);
          const slideOffset = dir * viewWidth;
          let incomingStartTransform = "";
          let outgoingEndTransform = "";
          let outgoingEndOpacity = "0";
          let outgoingFilter = "none";
          let incomingShadow = "none";
          let easing = "";
          let duration = "";
          if (isFlat) {
            incomingStartTransform = `translate3d(${slideOffset}px, 0, 0)`;
            outgoingEndTransform = `translate3d(${-slideOffset}px, 0, 0)`;
            outgoingEndOpacity = "1";
            outgoingFilter = "none";
            incomingShadow = "none";
            easing = "cubic-bezier(0.22, 1, 0.36, 1)";
            duration = "0.44s";
          } else {
            incomingStartTransform = `translate3d(${slideOffset}px, 0, 0)`;
            outgoingEndTransform = `translate3d(${-dir * Math.round(viewWidth * 0.14)}px, 0, 0) scale(0.70)`;
            outgoingEndOpacity = "0";
            outgoingFilter = "brightness(0.38) blur(1.5px)";
            incomingShadow = dir > 0 ? "-36px 0 90px rgba(0, 0, 0, 0.92), -10px 0 28px rgba(0, 0, 0, 0.75)" : "36px 0 90px rgba(0, 0, 0, 0.92), 10px 0 28px rgba(0, 0, 0, 0.75)";
            easing = "cubic-bezier(0.16, 1, 0.28, 1)";
            duration = "0.54s";
          }
          dom.img.style.transition = "none";
          dom.img.style.transform = incomingStartTransform;
          dom.img.style.boxShadow = incomingShadow;
          dom.img.style.opacity = "1";
          dom.img.style.zIndex = "2";
          void dom.img.offsetWidth;
          requestAnimationFrame(() => {
            dom.img.style.transition = `transform ${duration} ${easing}`;
            dom.imgPrev.style.transition = isFlat ? `transform ${duration} ${easing}` : `transform ${duration} ${easing}, opacity ${duration} ${easing}, filter ${duration} ${easing}`;
            dom.img.style.transform = "translate3d(0, 0, 0)";
            dom.imgPrev.style.transform = outgoingEndTransform;
            dom.imgPrev.style.opacity = outgoingEndOpacity;
            dom.imgPrev.style.filter = outgoingFilter;
          });
          this.transitionTimeout = setTimeout(() => {
            if (this.currentPostIndex === targetPostIndex && this.currentSlideIndex === targetSlideIndex) {
              dom.imgPrev.style.display = "none";
              dom.imgPrev.style.transform = "none";
              dom.imgPrev.style.opacity = "0";
              dom.imgPrev.style.filter = "none";
              dom.img.style.boxShadow = "none";
              dom.img.style.transition = "opacity 0.28s var(--immerse-smooth)";
              this.isTransitioning = false;
            }
          }, isFlat ? 470 : 570);
        } else {
          dom.img.src = slide.url;
          dom.img.style.transition = "opacity 0.32s var(--immerse-smooth)";
          dom.img.style.transform = "translate3d(0, 0, 0)";
          dom.img.style.boxShadow = "none";
          requestAnimationFrame(() => {
            dom.img.style.opacity = "1";
          });
        }
        const w = tempImg.naturalWidth;
        const h = tempImg.naturalHeight;
        this.overlay._updateBadgeText(`${w} \xD7 ${h} \u2022 Highest Quality`);
        this._preloadAdjacent();
      };
      tempImg.onload = onReady;
      tempImg.onerror = () => {
        if (this.currentPostIndex !== targetPostIndex || this.currentSlideIndex !== targetSlideIndex) return;
        if (this.spinnerTimeout) clearTimeout(this.spinnerTimeout);
        this.isLoading = false;
        this.isTransitioning = false;
        this.overlay.dom.spinner.classList.remove("immerse-spinner-visible");
        this.overlay.dom.img.src = slide.url;
        this.overlay.dom.img.style.opacity = "1";
        this.overlay.dom.imgPrev.style.opacity = "0";
        this.overlay.dom.imgPrev.style.display = "none";
        this.overlay._updateBadgeText(" No Resolution Info");
      };
      tempImg.src = slide.url;
    }
    _updateHeaderCounter() {
      const post = this.posts[this.currentPostIndex];
      const isFeed = isFeedContext(post?.tile);
      if (isFeed) {
        this.overlay.dom.counter.style.display = "none";
      } else {
        this.overlay.dom.counter.style.display = "inline-flex";
        const currentPostNum = this.currentPostIndex + 1;
        this.overlay._updateCounterText(`Photo ${currentPostNum}`);
      }
      if (this.overlay.dom?.viewPostBtn) {
        const url = this.getCurrentPostUrl();
        this.overlay.dom.viewPostBtn.style.display = url ? "inline-flex" : "none";
      }
      this.overlay.dom.prevPostBtn.disabled = this.currentPostIndex === 0;
      this.overlay.dom.nextPostBtn.disabled = false;
    }
    getCurrentPostUrl() {
      const post = this.posts[this.currentPostIndex];
      if (!post) return null;
      const tile = post.tile;
      if (tile) {
        const link = tile.matches && tile.matches('a[href*="/p/"], a[href*="/reel/"]') ? tile.getAttribute("href") : (tile.querySelector ? tile.querySelector('a[href*="/p/"], a[href*="/reel/"]')?.getAttribute("href") : null) || (tile.closest ? tile.closest('a[href*="/p/"], a[href*="/reel/"]')?.getAttribute("href") : null);
        if (link) {
          if (link.startsWith("http")) return link;
          return `https://www.instagram.com${link.startsWith("/") ? "" : "/"}${link}`;
        }
      }
      if (post.id && typeof post.id === "string" && post.id.startsWith("post_")) {
        const code = post.id.slice(5);
        return `https://www.instagram.com/p/${code}/`;
      }
      return null;
    }
    openPostOnInstagram() {
      const url = this.getCurrentPostUrl();
      if (url) {
        window.open(url, "_blank", "noopener,noreferrer");
      }
    }
    _updateCarouselControls(post) {
      const isFeed = isFeedContext(post?.tile);
      if (!isFeed || !post || !post.isCarousel && post.slides.length <= 1) {
        this.overlay.dom.carouselCtrl.style.display = "none";
        return;
      }
      this.overlay.dom.carouselCtrl.style.display = "flex";
      const totalSlides = Math.max(post.totalSlides || 0, post.slides.length);
      const currentSlideNum = this.currentSlideIndex + 1;
      this.overlay.dom.carouselLabel.textContent = `Slide ${currentSlideNum} of ${totalSlides}`;
      this.overlay.dom.prevSlideBtn.disabled = this.currentSlideIndex === 0;
      const hasNativeNext = !!findNativeCarouselNextButton(post.tile);
      const hasMore = this.currentSlideIndex < totalSlides - 1 || hasNativeNext;
      this.overlay.dom.nextSlideBtn.disabled = !hasMore;
      this.overlay.dom.dotsContainer.innerHTML = "";
      const dotsCount = Math.max(totalSlides, post.slides.length);
      for (let i = 0; i < dotsCount; i++) {
        const dot = createElement("div", {
          className: `immerse-dot ${i === this.currentSlideIndex ? "immerse-dot-active" : ""}`,
          attributes: { title: `Go to slide ${i + 1}` },
          events: {
            click: (e) => {
              e.stopPropagation();
              this.goToSlide(i);
            }
          }
        });
        this.overlay.dom.dotsContainer.appendChild(dot);
      }
    }
    _preloadAdjacent() {
      if (!this.posts || this.posts.length === 0) return;
      const targetIndices = [
        this.currentPostIndex - 2,
        this.currentPostIndex - 1,
        this.currentPostIndex + 1,
        this.currentPostIndex + 2
      ];
      for (const idx of targetIndices) {
        if (idx >= 0 && idx < this.posts.length) {
          const p = this.posts[idx];
          if (p?.slides?.[0]?.url) {
            const pre = new Image();
            pre.src = p.slides[0].url;
          }
        }
      }
      const post = this.posts[this.currentPostIndex];
      if (post && post.slides && isFeedContext(post.tile)) {
        if (post.slides[this.currentSlideIndex - 1]?.url) {
          const pre = new Image();
          pre.src = post.slides[this.currentSlideIndex - 1].url;
        }
        if (post.slides[this.currentSlideIndex + 1]?.url) {
          const pre = new Image();
          pre.src = post.slides[this.currentSlideIndex + 1].url;
        }
      }
    }
    nextPost() {
      this.lastNavTime = Date.now();
      this.navDirection = 1;
      this.overlay.zoom.resetZoomState();
      if (this.currentPostIndex < this.posts.length - 1) {
        this.goToPost(this.currentPostIndex + 1, 0);
      } else {
        this.pendingNavigation = {
          type: "post",
          direction: 1,
          fromPostIndex: this.currentPostIndex
        };
        this.overlay.dom.spinner.classList.add("immerse-spinner-visible");
        if (this.overlay.onLoadMore) {
          this.overlay.onLoadMore();
          if (this.loadMoreRetryInterval) clearInterval(this.loadMoreRetryInterval);
          let retries = 0;
          this.loadMoreRetryInterval = setInterval(() => {
            retries++;
            if (this.pendingNavigation?.type === "post") {
              if (this.posts.length > this.pendingNavigation.fromPostIndex + 1) {
                const target = this.pendingNavigation.fromPostIndex + 1;
                this.pendingNavigation = null;
                clearInterval(this.loadMoreRetryInterval);
                this.loadMoreRetryInterval = null;
                if (this.waitingTimeout) {
                  clearTimeout(this.waitingTimeout);
                  this.waitingTimeout = null;
                }
                this.overlay.dom.spinner.classList.remove("immerse-spinner-visible");
                this.goToPost(target, 0);
              } else if (retries < 6) {
                this.overlay.onLoadMore();
              } else {
                clearInterval(this.loadMoreRetryInterval);
                this.loadMoreRetryInterval = null;
              }
            } else {
              clearInterval(this.loadMoreRetryInterval);
              this.loadMoreRetryInterval = null;
            }
          }, 750);
        }
        if (this.waitingTimeout) clearTimeout(this.waitingTimeout);
        this.waitingTimeout = setTimeout(() => {
          if (this.pendingNavigation?.type === "post") {
            this.pendingNavigation = null;
            this.overlay.dom.spinner.classList.remove("immerse-spinner-visible");
          }
          if (this.loadMoreRetryInterval) {
            clearInterval(this.loadMoreRetryInterval);
            this.loadMoreRetryInterval = null;
          }
        }, 7e3);
      }
    }
    prevPost() {
      this.lastNavTime = Date.now();
      this.navDirection = -1;
      this.overlay.zoom.resetZoomState();
      this.pendingNavigation = null;
      if (this.loadMoreRetryInterval) {
        clearInterval(this.loadMoreRetryInterval);
        this.loadMoreRetryInterval = null;
      }
      if (this.currentPostIndex > 0) {
        this.goToPost(this.currentPostIndex - 1, 0);
      }
    }
    goToPost(postIndex, slideIndex = 0) {
      this.lastNavTime = Date.now();
      this.navDirection = postIndex >= this.currentPostIndex ? 1 : -1;
      this.overlay.zoom.resetZoomState();
      this.currentPostIndex = postIndex;
      this.currentSlideIndex = slideIndex;
      this.loadCurrent();
    }
    nextSlide() {
      const post = this.posts[this.currentPostIndex];
      if (!post || !isFeedContext(post.tile)) return;
      this.lastNavTime = Date.now();
      this.navDirection = 1;
      this.overlay.zoom.resetZoomState();
      const targetSlide = this.currentSlideIndex + 1;
      if (post.slides[targetSlide]) {
        this.goToSlide(targetSlide);
        this._prefetchNextNativeSlide(post);
        return;
      }
      this._requestNativeSlide(post, targetSlide);
    }
    prevSlide() {
      const post = this.posts[this.currentPostIndex];
      if (!post || !isFeedContext(post.tile)) return;
      this.lastNavTime = Date.now();
      this.navDirection = -1;
      this.overlay.zoom.resetZoomState();
      this.pendingNavigation = null;
      if (this.navPollInterval) {
        clearInterval(this.navPollInterval);
        this.navPollInterval = null;
      }
      if (this.currentSlideIndex > 0) {
        this.goToSlide(this.currentSlideIndex - 1);
      }
    }
    goToSlide(slideIndex) {
      const post = this.posts[this.currentPostIndex];
      if (!post || !isFeedContext(post.tile)) return;
      this.lastNavTime = Date.now();
      this.navDirection = slideIndex >= this.currentSlideIndex ? 1 : -1;
      this.overlay.zoom.resetZoomState();
      if (post.slides[slideIndex]) {
        this.currentSlideIndex = slideIndex;
        this.loadCurrent();
      } else {
        this._requestNativeSlide(post, slideIndex);
      }
    }
    /**
     * Moves Instagram's native carousel so that the given slide gets mounted, using the
     * pagination dot for a direct jump or the native Next/Previous button for one step.
     *
     * @returns {boolean} Whether a native control was found and triggered.
     */
    _moveNativeCarouselToward(post, targetSlideIndex) {
      const dot = findCarouselDots(post.tile)[targetSlideIndex];
      if (dot) {
        dot.click();
        return true;
      }
      const activeIndex = getActiveCarouselIndex(post.tile);
      const fromIndex = activeIndex >= 0 ? activeIndex : this.currentSlideIndex;
      if (targetSlideIndex === fromIndex) return true;
      const nativeButton = targetSlideIndex > fromIndex ? findNativeCarouselNextButton(post.tile) : findNativeCarouselPrevButton(post.tile);
      if (!nativeButton) return false;
      nativeButton.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
      nativeButton.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      return true;
    }
    /**
     * Shows a slide that Instagram has not mounted yet: drives the native carousel
     * towards it and shows the slide as soon as its image appears.
     */
    _requestNativeSlide(post, targetSlideIndex) {
      this.pendingNavigation = {
        type: "slide",
        direction: this.navDirection,
        targetSlideIndex
      };
      this.overlay.dom.spinner.classList.add("immerse-spinner-visible");
      if (this.navPollInterval) {
        clearInterval(this.navPollInterval);
        this.navPollInterval = null;
      }
      if (!this._moveNativeCarouselToward(post, targetSlideIndex)) {
        this._cancelNativeSlideRequest(post);
        return;
      }
      let attempts = 0;
      this.navPollInterval = setInterval(() => {
        attempts++;
        if (this.posts[this.currentPostIndex] !== post) {
          clearInterval(this.navPollInterval);
          this.navPollInterval = null;
          return;
        }
        this._syncPostSlides(post);
        if (post.slides[targetSlideIndex]) {
          clearInterval(this.navPollInterval);
          this.navPollInterval = null;
          this.pendingNavigation = null;
          this.overlay.dom.spinner.classList.remove("immerse-spinner-visible");
          this.currentSlideIndex = targetSlideIndex;
          this.loadCurrent();
        } else if (attempts >= 45) {
          clearInterval(this.navPollInterval);
          this.navPollInterval = null;
          this._cancelNativeSlideRequest(post);
        }
      }, 60);
    }
    /**
     * Gives up on a pending slide request, falling back to the closest discovered slide
     * if the current index has no image.
     */
    _cancelNativeSlideRequest(post) {
      if (this.pendingNavigation?.type === "slide") {
        this.pendingNavigation = null;
        this.overlay.dom.spinner.classList.remove("immerse-spinner-visible");
      }
      if (!post.slides[this.currentSlideIndex]) {
        let nearest = -1;
        post.slides.forEach((slide, index) => {
          if (slide && (nearest === -1 || Math.abs(index - this.currentSlideIndex) < Math.abs(nearest - this.currentSlideIndex))) {
            nearest = index;
          }
        });
        if (nearest !== -1) {
          this.currentSlideIndex = nearest;
          this.loadCurrent();
          return;
        }
      }
      this._updateCarouselControls(post);
    }
    /**
     * Keeps the slides after the current one mounted so forward navigation is instant.
     */
    _prefetchNextNativeSlide(post) {
      const nextIndex = this.currentSlideIndex + 1;
      const totalSlides = Math.max(post.totalSlides || 0, post.slides.length);
      const missingNext = nextIndex < totalSlides && !post.slides[nextIndex];
      const missingAfter = nextIndex + 1 < totalSlides && !post.slides[nextIndex + 1];
      if (!missingNext && !missingAfter) return;
      if (this._moveNativeCarouselToward(post, nextIndex)) {
        setTimeout(() => {
          this._syncPostSlides(post);
          this._updateCarouselControls(post);
        }, 80);
      }
    }
    completeTransitionImmediately() {
      if (this.transitionTimeout) {
        clearTimeout(this.transitionTimeout);
        this.transitionTimeout = null;
      }
      const dom = this.overlay.dom;
      if (dom?.imgPrev) {
        dom.imgPrev.style.transition = "none";
        dom.imgPrev.style.display = "none";
        dom.imgPrev.style.transform = "none";
        dom.imgPrev.style.filter = "none";
        dom.imgPrev.style.opacity = "0";
      }
      if (dom?.img) {
        dom.img.style.transition = "none";
        dom.img.style.transform = "translate3d(0, 0, 0)";
        dom.img.style.boxShadow = "none";
        dom.img.style.opacity = "1";
      }
      this.isTransitioning = false;
    }
  };

  // src/modules/viewer/post-info.js
  var INSTAGRAM_ORIGIN = "https://www.instagram.com";
  function createPostInfoDom() {
    const linkAttributes = { target: "_blank", rel: "noopener noreferrer" };
    const avatar = createElement("img", {
      className: "immerse-post-info-avatar",
      attributes: { alt: "", draggable: "false" }
    });
    const avatarLink = createElement("a", {
      className: "immerse-post-info-avatar-link",
      attributes: { ...linkAttributes, tabindex: "-1", "aria-hidden": "true" },
      children: [avatar]
    });
    avatar.addEventListener("error", () => {
      avatarLink.style.display = "none";
    });
    const author = createElement("a", { className: "immerse-post-info-author", attributes: linkAttributes });
    const time = createElement("time", { className: "immerse-post-info-time" });
    const meta = createElement("div", { className: "immerse-post-info-meta", children: [author, time] });
    const caption = createElement("p", { className: "immerse-post-info-caption" });
    const body = createElement("div", { className: "immerse-post-info-body", children: [meta, caption] });
    const root = createElement("div", {
      className: "immerse-post-info",
      style: { display: "none" },
      children: [avatarLink, body]
    });
    return { root, avatarLink, avatar, author, time, caption };
  }
  function renderPostInfo(els, info, enabled) {
    if (!els) return;
    if (!enabled || !info || !info.username) {
      els.root.style.display = "none";
      return;
    }
    const profileUrl = `${INSTAGRAM_ORIGIN}/${encodeURIComponent(info.username)}/`;
    els.author.textContent = info.username;
    els.author.href = profileUrl;
    els.author.title = `Open ${info.username}'s profile`;
    els.avatarLink.href = profileUrl;
    if (info.avatarUrl) {
      els.avatar.src = info.avatarUrl;
      els.avatarLink.style.display = "";
    } else {
      els.avatar.removeAttribute("src");
      els.avatarLink.style.display = "none";
    }
    els.time.textContent = info.timeText || "";
    els.time.style.display = info.timeText ? "" : "none";
    if (info.dateTime) {
      els.time.setAttribute("datetime", info.dateTime);
    } else {
      els.time.removeAttribute("datetime");
    }
    els.time.title = info.dateTitle || "";
    els.caption.textContent = info.caption || "";
    els.caption.style.display = info.caption ? "" : "none";
    els.root.style.display = "flex";
  }

  // src/modules/viewer/dom.js
  function createOverlayDom(overlay) {
    const root = createElement("div", {
      className: "immerse-overlay-root",
      attributes: { "aria-modal": "true", role: "dialog" }
    });
    const backdrop = createElement("div", {
      className: "immerse-backdrop",
      events: { click: (e) => {
        if (e.target === backdrop || e.target === stage) overlay.close();
      } }
    });
    const header = createElement("div", { className: "immerse-header" });
    const badgeText = createElement("span", {
      className: "immerse-badge-text",
      textContent: "Immersive View"
    });
    const showBadge = !!overlay.options.showResolutionBadge;
    const badge = createElement("div", {
      className: "immerse-badge",
      style: { display: showBadge ? "inline-flex" : "none" }
    });
    badge.append(badgeText);
    const counterText = createElement("span", {
      className: "immerse-counter-text",
      textContent: "Photo 1"
    });
    const counter = createElement("div", { className: "immerse-counter" });
    counter.append(counterText);
    const headerLeft = createElement("div", { className: "immerse-header-left" });
    headerLeft.append(badge, counter);
    const controls = createElement("div", { className: "immerse-controls" });
    const viewPostBtn = createElement("button", {
      className: "immerse-btn immerse-btn-view-post",
      innerHTML: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>',
      attributes: { title: "View Post on Instagram (V)", "aria-label": "View Post on Instagram" },
      events: { click: () => overlay.nav.openPostOnInstagram() }
    });
    const zoomResetBtn = createElement("button", {
      className: "immerse-btn immerse-btn-zoom",
      textContent: "100%",
      attributes: { title: "Reset zoom (0)", "aria-label": "Reset zoom" },
      events: { click: () => overlay.zoom.resetTransform() }
    });
    const fullscreenBtn = createElement("button", {
      className: "immerse-btn immerse-btn-fullscreen",
      innerHTML: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>',
      attributes: { title: "Toggle Fullscreen (F)", "aria-label": "Toggle Fullscreen" },
      events: { click: () => overlay.events.toggleNativeFullscreen() }
    });
    const closeBtn = createElement("button", {
      className: "immerse-btn immerse-btn-close",
      innerHTML: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
      attributes: { title: "Close (Esc)", "aria-label": "Close" },
      events: { click: () => overlay.close() }
    });
    controls.append(viewPostBtn, zoomResetBtn, fullscreenBtn, closeBtn);
    header.append(headerLeft, controls);
    const stage = createElement("div", {
      className: "immerse-stage",
      events: {
        wheel: overlay.zoom.handleWheel,
        mousedown: overlay.zoom.handleMouseDown,
        dblclick: overlay.zoom.handleDblClick
      }
    });
    const prevPostBtn = createElement("button", {
      className: "immerse-nav-btn immerse-nav-prev",
      innerHTML: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"/></svg>',
      attributes: { title: "Previous Post (Left Arrow)", "aria-label": "Previous Post" },
      events: {
        click: (e) => {
          e.stopPropagation();
          overlay.nav.prevPost();
        },
        dblclick: (e) => {
          e.stopPropagation();
          e.preventDefault();
        }
      }
    });
    const nextPostBtn = createElement("button", {
      className: "immerse-nav-btn immerse-nav-next",
      innerHTML: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"/></svg>',
      attributes: { title: "Next Post (Right Arrow)", "aria-label": "Next Post" },
      events: {
        click: (e) => {
          e.stopPropagation();
          overlay.nav.nextPost();
        },
        dblclick: (e) => {
          e.stopPropagation();
          e.preventDefault();
        }
      }
    });
    const imgWrapper = createElement("div", { className: "immerse-image-wrapper" });
    const imgPrev = createElement("img", {
      className: "immerse-image immerse-image-prev",
      attributes: { draggable: "false" },
      style: { opacity: "0", display: "none", pointerEvents: "none" }
    });
    const img = createElement("img", {
      className: "immerse-image immerse-image-curr",
      attributes: { draggable: "false" },
      style: { opacity: "0", pointerEvents: "none" }
    });
    const shield = createElement("div", {
      className: "immerse-shield",
      attributes: { "aria-hidden": "true" }
    });
    const spinner = createElement("div", {
      className: "immerse-spinner",
      innerHTML: '<div class="immerse-spinner-ring"></div>'
    });
    imgWrapper.append(imgPrev, img, shield, spinner);
    const carouselCtrl = createElement("div", {
      className: "immerse-carousel-controller",
      style: { display: "none" }
    });
    const prevSlideBtn = createElement("button", {
      className: "immerse-carousel-btn",
      innerHTML: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"/></svg>',
      attributes: { title: "Previous Slide (Up Arrow)", "aria-label": "Previous Slide" },
      events: {
        click: (e) => {
          e.stopPropagation();
          overlay.nav.prevSlide();
        },
        dblclick: (e) => {
          e.stopPropagation();
          e.preventDefault();
        }
      }
    });
    const dotsContainer = createElement("div", { className: "immerse-dots" });
    const nextSlideBtn = createElement("button", {
      className: "immerse-carousel-btn",
      innerHTML: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"/></svg>',
      attributes: { title: "Next Slide (Down Arrow)", "aria-label": "Next Slide" },
      events: {
        click: (e) => {
          e.stopPropagation();
          overlay.nav.nextSlide();
        },
        dblclick: (e) => {
          e.stopPropagation();
          e.preventDefault();
        }
      }
    });
    const carouselLabel = createElement("span", {
      className: "immerse-carousel-label",
      textContent: "Slide 1/1"
    });
    carouselCtrl.append(prevSlideBtn, dotsContainer, carouselLabel, nextSlideBtn);
    stage.append(prevPostBtn, imgWrapper, nextPostBtn, carouselCtrl);
    const postInfo = createPostInfoDom();
    root.append(backdrop, header, stage, postInfo.root);
    root.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
    root.addEventListener("dragstart", (e) => e.preventDefault());
    root.addEventListener("selectstart", (e) => e.preventDefault());
    return {
      root,
      backdrop,
      header,
      badge,
      badgeText,
      counter,
      counterText,
      viewPostBtn,
      zoomResetBtn,
      fullscreenBtn,
      closeBtn,
      stage,
      prevPostBtn,
      nextPostBtn,
      imgWrapper,
      imgPrev,
      img,
      shield,
      spinner,
      carouselCtrl,
      prevSlideBtn,
      nextSlideBtn,
      dotsContainer,
      carouselLabel,
      postInfo
    };
  }

  // src/modules/viewer-overlay.js
  var ViewerOverlay = class {
    constructor(options = {}) {
      this.options = options;
      this.onLoadMore = options.onLoadMore || null;
      this.onClose = options.onClose || null;
      this.isOpen = false;
      this.nav = new NavigationController(this);
      this.zoom = new ZoomPanController(this);
      this.events = new EventsController(this);
      this._badgeTextTimeout = null;
      this._counterTextTimeout = null;
      this.dom = null;
    }
    /**
     * Builds the DOM elements for the overlay with modern frosted glass styling.
     */
    _ensureDom() {
      if (this.dom) return;
      this.dom = createOverlayDom(this);
    }
    /**
     * Opens the lightbox overlay with the complete gallery of posts.
     *
     * @param {Array<Object>} posts Array of post objects
     * @param {number} [startPostIndex=0]
     * @param {number} [startSlideIndex=0]
     */
    open(posts, startPostIndex = 0, startSlideIndex = 0) {
      if (!posts || posts.length === 0) return;
      this._ensureDom();
      this.nav.posts = posts;
      this.nav.currentPostIndex = Math.max(0, Math.min(startPostIndex, posts.length - 1));
      this.nav.currentSlideIndex = startSlideIndex;
      if (this.dom.img) {
        this.dom.img.src = "";
        this.dom.img.style.opacity = "0";
        this.dom.img.style.transform = "translate3d(0, 0, 0)";
      }
      if (this.dom.imgPrev) {
        this.dom.imgPrev.src = "";
        this.dom.imgPrev.style.display = "none";
        this.dom.imgPrev.style.opacity = "0";
      }
      if (!document.body.contains(this.dom.root)) {
        document.body.appendChild(this.dom.root);
      }
      requestAnimationFrame(() => {
        this.dom.root.classList.add("immerse-active");
        this.events.setup();
      });
      this.isOpen = true;
      this.nav.loadCurrent();
    }
    /**
     * Closes the lightbox overlay.
     */
    close() {
      if (!this.isOpen || !this.dom) return;
      this.dom.root.classList.remove("immerse-active");
      this.dom.root.classList.remove("immerse-controls-hidden");
      this.dom.root.classList.remove("immerse-cursor-hidden");
      this.events.cleanup();
      if (this.nav.spinnerTimeout) {
        clearTimeout(this.nav.spinnerTimeout);
        this.nav.spinnerTimeout = null;
      }
      if (this._badgeTextTimeout) {
        clearTimeout(this._badgeTextTimeout);
        this._badgeTextTimeout = null;
      }
      if (this._counterTextTimeout) {
        clearTimeout(this._counterTextTimeout);
        this._counterTextTimeout = null;
      }
      if (this.nav.waitingTimeout) {
        clearTimeout(this.nav.waitingTimeout);
        this.nav.waitingTimeout = null;
      }
      if (this.nav.navPollInterval) {
        clearInterval(this.nav.navPollInterval);
        this.nav.navPollInterval = null;
      }
      if (this.nav.loadMoreRetryInterval) {
        clearInterval(this.nav.loadMoreRetryInterval);
        this.nav.loadMoreRetryInterval = null;
      }
      this.nav.pendingNavigation = null;
      this.nav.activeLoadingImg = null;
      this.isOpen = false;
      this.nav.completeTransitionImmediately();
      this.zoom.resetTransform();
      if (this.dom?.img) {
        this.dom.img.src = "";
        this.dom.img.style.opacity = "0";
      }
      if (this.dom?.imgPrev) {
        this.dom.imgPrev.src = "";
        this.dom.imgPrev.style.display = "none";
        this.dom.imgPrev.style.opacity = "0";
      }
      if (typeof this.onClose === "function") {
        try {
          this.onClose();
        } catch (err) {
          console.warn("[Immerse] Error in onClose handler:", err);
        }
      }
      setTimeout(() => {
        if (!this.isOpen && this.dom?.root.parentElement) {
          this.dom.root.parentElement.removeChild(this.dom.root);
        }
      }, 250);
    }
    /**
     * Updates posts dynamically when Instagram loads more items in the background.
     *
     * @param {Array<Object>} newPosts
     */
    updatePosts(newPosts) {
      this.nav.updatePosts(newPosts);
    }
    /**
     * Updates overlay options dynamically when settings change.
     *
     * @param {Object} newSettings
     */
    updateSettings(newSettings = {}) {
      this.options = { ...this.options, ...newSettings };
      if (this.dom?.badge) {
        const showBadge = !!this.options.showResolutionBadge;
        this.dom.badge.style.display = showBadge ? "inline-flex" : "none";
      }
      if (this.isOpen) {
        this.renderPostInfo(this.nav.posts[this.nav.currentPostIndex]);
      }
    }
    /**
     * Shows the author, time and caption of a post in the post info strip.
     *
     * @param {Object} [post]
     */
    renderPostInfo(post) {
      renderPostInfo(this.dom?.postInfo, post?.info || null, this.options.showPostInfo !== false);
    }
    /**
     * Smoothly updates resolution badge text with a liquid glide transition.
     *
     * @param {string} text
     */
    _updateBadgeText(text) {
      if (!this.dom?.badgeText) return;
      if (this.dom.badgeText.textContent === text) return;
      if (this._badgeTextTimeout) clearTimeout(this._badgeTextTimeout);
      this.dom.badgeText.classList.add("immerse-text-fading");
      this._badgeTextTimeout = setTimeout(() => {
        if (this.dom?.badgeText) {
          this.dom.badgeText.textContent = text;
          this.dom.badgeText.classList.remove("immerse-text-fading");
        }
      }, 120);
    }
    /**
     * Smoothly updates photo counter text with a liquid glide transition.
     *
     * @param {string} text
     */
    _updateCounterText(text) {
      if (!this.dom?.counterText) return;
      if (this.dom.counterText.textContent === text) return;
      if (this._counterTextTimeout) clearTimeout(this._counterTextTimeout);
      this.dom.counterText.classList.add("immerse-text-fading");
      this._counterTextTimeout = setTimeout(() => {
        if (this.dom?.counterText) {
          this.dom.counterText.textContent = text;
          this.dom.counterText.classList.remove("immerse-text-fading");
        }
      }, 120);
    }
    /* ---------------- Zoom & Pan Transforms managed by ZoomPanController ---------------- */
    /* ---------------- Events and Idle Timers managed by EventsController ---------------- */
  };

  // src/modules/hover-button.js
  var HoverButtonManager = class {
    /**
     * @param {Object} options
     * @param {(targetImg: HTMLImageElement, container: HTMLElement) => void} options.onTrigger
     * @param {() => Object} options.getSettings
     */
    constructor({ onTrigger, getSettings }) {
      this.onTrigger = onTrigger;
      this.getSettings = getSettings;
      this.tileToButtonMap = /* @__PURE__ */ new Map();
      this.buttonHosts = /* @__PURE__ */ new WeakMap();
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
      document.addEventListener("pointerover", (e) => {
        const settings = this.getSettings ? this.getSettings() : { enabled: true };
        if (!settings.enabled) return;
        const target = e.target;
        if (!target || !target.closest) return;
        const tile = target.closest('a[href*="/p/"]') || target.closest("article");
        if (tile && !isLegitimatePhotoPost(tile)) return;
        let btn = tile ? this.tileToButtonMap.get(tile) : null;
        if (!btn) {
          const media = findPostMediaContainer(target);
          if (media) btn = this.tileToButtonMap.get(media);
        }
        const host = this._getButtonHost(btn);
        if (btn && host && !host.contains(target)) {
          if (this.activeButton === btn) {
            btn.classList.remove("immerse-visible");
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
            this.activeButton.classList.remove("immerse-visible");
          }
          this.activeButton = btn;
          btn.classList.add("immerse-visible");
        }
      }, { passive: true });
      document.addEventListener("pointerout", (e) => {
        const target = e.target;
        if (!target || !target.closest) return;
        const tile = target.closest('a[href*="/p/"]') || target.closest("article");
        if (tile && this.tileToButtonMap.has(tile)) {
          const btn = this.tileToButtonMap.get(tile);
          const host = this._getButtonHost(btn) || tile;
          const related = e.relatedTarget;
          const isStillInMedia = !!related && host.contains(related);
          if (!isStillInMedia) {
            if (hideTimer) clearTimeout(hideTimer);
            hideTimer = setTimeout(() => {
              btn.classList.remove("immerse-visible");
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
      const tile = imgElement.closest('a[href*="/p/"]') || imgElement.closest("article") || container;
      if (!tile || !isLegitimatePhotoPost(tile) || this.tileToButtonMap.has(tile)) return;
      const mediaContainer = findPostMediaContainer(imgElement);
      const mount = findOverlayMount(mediaContainer, imgElement);
      if (!mount) return;
      if (window.getComputedStyle(mount).position === "static") {
        mount.style.position = "relative";
      }
      const btnContainer = createElement("div", {
        className: "immerse-hover-btn-container"
      });
      const btn = createElement("button", {
        className: "immerse-hover-btn",
        attributes: {
          type: "button",
          title: "View in Fullscreen (Immerse)",
          "aria-label": "View in Fullscreen"
        },
        innerHTML: `
        <svg viewBox="0 0 24 24" fill="none">
          <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        <span>HD</span>
      `
      });
      btn.addEventListener("click", (e) => {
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
        this.activeButton.classList.remove("immerse-visible");
        this.activeButton = null;
      }
    }
  };

  // src/modules/media-detector.js
  var MediaDetector = class {
    /**
     * @param {Object} options
     * @param {(img: HTMLImageElement, container: HTMLElement) => void} options.onMediaFound
     */
    constructor({ onMediaFound }) {
      this.onMediaFound = onMediaFound;
      this.processedImages = /* @__PURE__ */ new WeakSet();
      this.mediaEntries = [];
      this.observer = null;
      this._rafScheduled = false;
      this._pendingNodes = [];
    }
    /**
     * Starts observing the DOM for media elements.
     */
    start() {
      this.scan(document.body);
      this.observer = new MutationObserver((mutations) => {
        let shouldScan = false;
        for (const mutation of mutations) {
          if (mutation.type === "childList" && mutation.addedNodes.length > 0) {
            for (let i = 0; i < mutation.addedNodes.length; i++) {
              const node = mutation.addedNodes[i];
              if (node.nodeType === Node.ELEMENT_NODE) {
                this._pendingNodes.push(node);
                shouldScan = true;
              }
            }
          } else if (mutation.type === "attributes" && mutation.target) {
            this._pendingNodes.push(mutation.target);
            shouldScan = true;
          }
        }
        if (shouldScan && !this._rafScheduled) {
          this._rafScheduled = true;
          requestAnimationFrame(() => {
            this._processPendingNodes();
            this._rafScheduled = false;
          });
        }
      });
      this.observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["src", "srcset"]
      });
    }
    /**
     * Clears all accumulated media entries and the processed-image registry.
     * Call this whenever the user navigates to a different Instagram context
     * (e.g. profile → feed) so stale entries from the previous context don't
     * contaminate the new gallery sequence.
     */
    reset() {
      this.mediaEntries = [];
      this.processedImages = /* @__PURE__ */ new WeakSet();
      this._pendingNodes = [];
    }
    /**
     * Stops the mutation observer.
     */
    stop() {
      if (this.observer) {
        this.observer.disconnect();
        this.observer = null;
      }
      this._pendingNodes = [];
    }
    _processPendingNodes() {
      const nodes = this._pendingNodes.splice(0, this._pendingNodes.length);
      for (const node of nodes) {
        this.scan(node);
      }
    }
    /**
     * Scans a root element strictly for legitimate Instagram post and grid images.
     *
     * @param {HTMLElement} root
     */
    scan(root) {
      if (!root) return;
      if (root.tagName === "IMG") {
        const tile = findClosestPost(root);
        if (tile && isLegitimatePhotoPost(tile) && isLegitimatePostImage(root)) {
          if (!this.processedImages.has(root)) {
            this.processedImages.add(root);
            this.mediaEntries.push({ img: root, container: tile });
            this.onMediaFound(root, tile);
          }
        }
        return;
      }
      if (!root.querySelectorAll) return;
      const postTiles = Array.from(root.querySelectorAll('a[href*="/p/"], article'));
      if (root.matches && (root.matches('a[href*="/p/"]') || root.tagName === "ARTICLE")) {
        postTiles.push(root);
      }
      for (const tile of postTiles) {
        if (!isLegitimatePhotoPost(tile)) {
          continue;
        }
        const images = Array.from(tile.querySelectorAll("img[src], img[srcset]"));
        for (const img of images) {
          if (this.processedImages.has(img)) continue;
          if (!isLegitimatePostImage(img)) continue;
          this.processedImages.add(img);
          this.mediaEntries.push({ img, container: tile });
          this.onMediaFound(img, tile);
        }
      }
    }
    /**
     * Returns all currently detected legitimate media entries.
     * @returns {Array<{img: HTMLImageElement, container: HTMLElement}>}
     */
    getMediaEntries() {
      return this.mediaEntries;
    }
    /**
     * Resolves all media items in the same post or carousel for the given image.
     *
     * @param {HTMLImageElement} img
     * @param {HTMLElement} [container]
     * @returns {Array<{url: string, width?: number, height?: number}>}
     */
    resolvePostMediaItems(img, container) {
      const postContainer = findClosestPost(container || img);
      if (!postContainer) {
        return [{ url: getHighestResolutionUrl(img), originalElement: img }];
      }
      const postImages = findPostImages(postContainer);
      if (postImages.length <= 1) {
        return [{ url: getHighestResolutionUrl(img), originalElement: img }];
      }
      const items = [];
      const seenUrls = /* @__PURE__ */ new Set();
      for (const imageEl of postImages) {
        const url = getHighestResolutionUrl(imageEl);
        if (url && !seenUrls.has(url)) {
          seenUrls.add(url);
          items.push({
            url,
            width: imageEl.naturalWidth || 1080,
            height: imageEl.naturalHeight || 1080,
            originalElement: imageEl
          });
        }
      }
      return items.length > 0 ? items : [{ url: getHighestResolutionUrl(img), originalElement: img }];
    }
  };

  // src/modules/gallery-sequencer.js
  function getPostIdentifier(tile, fallbackUrl = "") {
    if (tile) {
      const permalink = tile.matches && tile.matches('a[href*="/p/"]') ? tile.getAttribute("href") : tile.querySelector ? tile.querySelector('a[href*="/p/"]')?.getAttribute("href") : null;
      if (permalink) {
        const match = permalink.match(/\/p\/([a-zA-Z0-9_-]+)/);
        if (match) return `post_${match[1]}`;
      }
    }
    if (fallbackUrl) {
      const fileMatch = fallbackUrl.match(/\/([^\/?#]+)\.jpg/);
      if (fileMatch) return `asset_${fileMatch[1]}`;
      return `url_${fallbackUrl.slice(0, 100)}`;
    }
    return `tile_${Math.random().toString(36).slice(2, 9)}`;
  }
  var GallerySequencer = class {
    constructor() {
      this.posts = [];
      this.listeners = /* @__PURE__ */ new Set();
    }
    /**
     * Clears all accumulated posts from the sequence.
     * Call this on SPA navigation so profile posts don't bleed into the feed
     * gallery (or vice versa) after a context switch.
     */
    reset() {
      this.posts = [];
    }
    /**
     * Synchronizes and accumulates legitimate post tiles in visual reading order.
     * Preserves previously discovered posts and slides across Instagram's virtual list unmounts.
     *
     * @param {Array<{img: HTMLImageElement, container: HTMLElement}>} mediaEntries
     * @returns {Array<Object>}
     */
    syncSequence(mediaEntries) {
      if (!mediaEntries || mediaEntries.length === 0) return this.posts;
      const validEntries = mediaEntries.filter((entry) => {
        return entry.img && isLegitimatePostImage(entry.img);
      });
      const postMap = /* @__PURE__ */ new Map();
      for (const entry of validEntries) {
        const tile = entry.container || findClosestPost(entry.img);
        if (!tile || !isLegitimatePhotoPost(tile)) continue;
        if (!postMap.has(tile)) {
          postMap.set(tile, { tile, images: [] });
        }
        postMap.get(tile).images.push(entry.img);
      }
      const sortedTiles = Array.from(postMap.values()).sort((a, b) => {
        const rectA = a.tile.getBoundingClientRect();
        const rectB = b.tile.getBoundingClientRect();
        const topDiff = rectA.top + window.scrollY - (rectB.top + window.scrollY);
        if (Math.abs(topDiff) > 25) {
          return topDiff;
        }
        return rectA.left + window.scrollX - (rectB.left + window.scrollX);
      });
      let hasNewPosts = false;
      for (const group of sortedTiles) {
        const { tile } = group;
        const postImages = findPostImages(tile);
        if (postImages.length === 0) continue;
        const firstUrl = getHighestResolutionUrl(postImages[0]) || "";
        const postId = getPostIdentifier(tile, firstUrl);
        let existing = this.posts.find((p) => p.id === postId || p.tile === tile);
        if (!existing && firstUrl) {
          existing = this.posts.find((p) => p.slides.some((s) => s && s.url === firstUrl));
        }
        const uniqueSlides = existing ? existing.slides.slice() : [];
        mergeSlides(uniqueSlides, postImages, tile);
        if (countSlides(uniqueSlides) === 0) continue;
        const isFeed = isFeedContext(tile);
        const isCarousel = isFeed && (existing && existing.isCarousel || countSlides(uniqueSlides) > 1 || isCarouselPost(tile));
        const estCount = isFeed ? getEstimatedSlideCount(tile) : 1;
        const totalSlides = isFeed ? Math.max(existing?.totalSlides || 0, estCount, uniqueSlides.length) : 1;
        const info = isFeed ? extractPostInfo(tile) || existing?.info || null : null;
        if (existing) {
          existing.tile = tile;
          existing.slides = uniqueSlides;
          existing.isCarousel = isCarousel;
          existing.totalSlides = totalSlides;
          existing.info = info;
        } else {
          this.posts.push({
            id: postId,
            tile,
            slides: uniqueSlides,
            isCarousel,
            totalSlides,
            info
          });
          hasNewPosts = true;
        }
      }
      if (hasNewPosts) {
        this._notify();
      }
      return this.posts;
    }
    /**
     * Appends a newly discovered slide to a specific post without duplicating.
     *
     * @param {Object} post
     * @param {Object} slide
     * @returns {Object}
     */
    appendSlide(post, slide) {
      if (!post || !slide || !slide.url) return post;
      if (!isFeedContext(post.tile)) return post;
      if (!post.slides.some((s) => s && s.url === slide.url)) {
        post.slides.push(slide);
        post.isCarousel = true;
        post.totalSlides = Math.max(post.totalSlides || 0, post.slides.length);
        this._notify();
      }
      return post;
    }
    /**
     * Finds the post index and slide index for a clicked image.
     * For feed carousels the slide is the one the native carousel is currently showing,
     * since the user may have swiped past the image the hover button was attached to.
     *
     * @param {HTMLImageElement} targetImg
     * @param {HTMLElement} [container] The clicked post tile, used when the image has been
     *   unmounted (Instagram recycles carousel slides the user swiped past).
     * @returns {{postIndex: number, slideIndex: number}}
     */
    findLocation(targetImg, container) {
      const location = this._findImageLocation(targetImg) || this._findContainerLocation(container);
      if (!location) {
        return { postIndex: 0, slideIndex: 0 };
      }
      const post = this.posts[location.postIndex];
      if (post && post.isCarousel && isFeedContext(post.tile)) {
        const activeIndex = getActiveCarouselIndex(post.tile);
        if (activeIndex >= 0) {
          location.slideIndex = activeIndex;
        }
      }
      return location;
    }
    /**
     * @param {HTMLImageElement} targetImg
     * @returns {{postIndex: number, slideIndex: number}|null}
     */
    _findImageLocation(targetImg) {
      if (!targetImg || this.posts.length === 0) return null;
      const targetSrc = targetImg.currentSrc || targetImg.src || "";
      for (let pIdx = 0; pIdx < this.posts.length; pIdx++) {
        const post = this.posts[pIdx];
        for (let sIdx = 0; sIdx < post.slides.length; sIdx++) {
          const slide = post.slides[sIdx];
          if (!slide) continue;
          if (slide.element === targetImg || targetSrc && slide.url.includes(targetSrc)) {
            return { postIndex: pIdx, slideIndex: sIdx };
          }
        }
      }
      const foundTileIdx = this.posts.findIndex((p) => p.tile.contains(targetImg));
      if (foundTileIdx !== -1) {
        return { postIndex: foundTileIdx, slideIndex: 0 };
      }
      return null;
    }
    /**
     * @param {HTMLElement} [container]
     * @returns {{postIndex: number, slideIndex: number}|null}
     */
    _findContainerLocation(container) {
      if (!container) return null;
      const postIndex = this.posts.findIndex((p) => p.tile === container);
      return postIndex !== -1 ? { postIndex, slideIndex: 0 } : null;
    }
    get length() {
      return this.posts.length;
    }
    getPost(index) {
      return this.posts[index] || null;
    }
    subscribe(listener) {
      this.listeners.add(listener);
      return () => this.listeners.delete(listener);
    }
    _notify() {
      for (const listener of this.listeners) {
        try {
          listener(this.posts);
        } catch (e) {
          console.error("[GallerySequencer] Listener error:", e);
        }
      }
    }
  };

  // src/content.js
  var ImmerseApp = class {
    constructor() {
      this.overlay = null;
      this.hoverButtons = null;
      this.mediaDetector = null;
      this.sequencer = null;
      this.initialized = false;
    }
    async init() {
      if (this.initialized) return;
      const settings = await settingsStore.init();
      this.sequencer = new GallerySequencer();
      this.overlay = new ViewerOverlay({
        ...settings,
        onLoadMore: () => this.handleLoadMore(),
        onClose: () => this.handleClose()
      });
      this.hoverButtons = new HoverButtonManager({
        onTrigger: (img, container) => this.handleTrigger(img, container),
        getSettings: () => settingsStore.get()
      });
      this.mediaDetector = new MediaDetector({
        onMediaFound: (img, container) => {
          const currentSettings = settingsStore.get();
          if (currentSettings.enabled) {
            this.hoverButtons.attach(img, container);
            if (this.overlay?.isOpen) {
              const updatedPosts = this.sequencer.syncSequence(this.mediaDetector.getMediaEntries());
              this.overlay.updatePosts(updatedPosts);
            }
          }
        }
      });
      settingsStore.subscribe((newSettings) => {
        this.handleSettingsChange(newSettings);
      });
      if (typeof chrome !== "undefined" && chrome.runtime?.onMessage) {
        chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
          if (message.type === "GET_STATUS") {
            sendResponse({
              active: true,
              settings: settingsStore.get(),
              overlayOpen: this.overlay?.isOpen || false,
              totalPosts: this.sequencer?.length || 0
            });
          } else if (message.type === "SETTINGS_CHANGED") {
            for (const [k, v] of Object.entries(message.settings || {})) {
              settingsStore.set(k, v);
            }
            this.handleSettingsChange(settingsStore.get());
            sendResponse({ success: true });
          }
          return true;
        });
      }
      if (settings.enabled) {
        this.mediaDetector.start();
      }
      this._lastNavContext = this._getPageContext();
      this._handleNavigation = () => this._onSpaNavigation();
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
      window.addEventListener("popstate", this._handleNavigation);
      setInterval(() => {
        const currentContext = this._getPageContext();
        if (currentContext !== this._lastNavContext) {
          this._handleNavigation();
        }
      }, 400);
      this.initialized = true;
      console.log("[Immerse] Instagram High-Resolution Extension loaded.");
    }
    /**
     * Classifies the current Instagram page context based on the URL pathname.
     *
     * @returns {string} E.g. 'feed', 'profile:@username', or 'other'
     */
    _getPageContext() {
      const path = window.location.pathname.replace(/\/+$/, "") || "/";
      if (path === "/" || path.startsWith("/feed")) return "feed";
      if (path.startsWith("/explore")) return "explore";
      if (path.startsWith("/direct")) return "direct";
      if (path.startsWith("/reels")) return "reels";
      const parts = path.split("/").filter(Boolean);
      if (parts.length > 0 && !["p", "reel", "tv", "stories"].includes(parts[0])) {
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
        console.log(`[Immerse] Context switched: ${this._lastNavContext} \u2192 ${newContext}. Resetting gallery state.`);
        this._lastNavContext = newContext;
        if (this.overlay?.isOpen) {
          this.overlay.close();
        }
        this.mediaDetector?.reset();
        this.sequencer?.reset();
      }
      const currentSettings = settingsStore.get();
      if (currentSettings.enabled) {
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
      const currentContext = this._getPageContext();
      if (currentContext !== this._lastNavContext) {
        this._lastNavContext = currentContext;
        this.mediaDetector?.reset();
        this.sequencer?.reset();
      }
      if (this.overlay) {
        this.overlay.updateSettings(settings);
      }
      this.savedScrollY = window.scrollY;
      if (this.mediaDetector) {
        this.mediaDetector.scan(document.body);
      }
      const posts = this.sequencer.syncSequence(this.mediaDetector.getMediaEntries());
      if (posts.length > 0) {
        const { postIndex, slideIndex } = this.sequencer.findLocation(targetImg, container);
        this.overlay.open(posts, postIndex, slideIndex);
      } else {
        const items = this.mediaDetector.resolvePostMediaItems(targetImg, container);
        this.overlay.open([{ id: "post-0", tile: container, slides: items }], 0, 0);
      }
    }
    /**
     * Restores user's scroll position when overlay closes, preventing feed jumps.
     */
    handleClose() {
      if (typeof this.savedScrollY === "number") {
        window.scrollTo({ top: this.savedScrollY, behavior: "instant" });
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
      const scrollStep = Math.round(window.innerHeight * 1.5);
      window.scrollBy({ top: scrollStep, behavior: "smooth" });
      window.dispatchEvent(new Event("scroll", { bubbles: true }));
      const scrollEl = document.scrollingElement || document.documentElement || document.body;
      if (scrollEl) {
        scrollEl.dispatchEvent(new Event("scroll", { bubbles: true }));
      }
      const mainEl = document.querySelector("main") || document.querySelector('div[role="main"]');
      if (mainEl && mainEl.scrollHeight > mainEl.clientHeight) {
        mainEl.scrollBy({ top: scrollStep, behavior: "smooth" });
        mainEl.dispatchEvent(new Event("scroll", { bubbles: true }));
      }
      setTimeout(() => {
        this._isLoadingMore = false;
      }, 700);
    }
  };
  var app = new ImmerseApp();
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => app.init());
  } else {
    app.init();
  }
})();
