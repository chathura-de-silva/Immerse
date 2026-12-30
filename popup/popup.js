/**
 * popup.js
 * Controls settings interactions in the extension popup and syncs with chrome.storage.
 */

const DEFAULT_SETTINGS = {
  enabled: true,
  showResolutionBadge: false,
  showPostInfo: true,
  wheelZoom: true,
  transitionStyle: 'parallax'
};

const dom = {
  toggleEnabled: document.getElementById('toggle-enabled'),
  toggleBadge: document.getElementById('toggle-badge'),
  togglePostInfo: document.getElementById('toggle-post-info'),
  toggleZoom: document.getElementById('toggle-zoom'),
  masterStatus: document.getElementById('master-status'),
  versionTag: document.getElementById('version-tag'),
  transitionRadios: document.querySelectorAll('input[name="transitionStyle"]')
};

/**
 * Reflects the master switch in the popup: status line and dimmed settings while off.
 *
 * @param {boolean} enabled
 */
function applyEnabledState(enabled) {
  document.body.classList.toggle('is-disabled', !enabled);
  dom.masterStatus.textContent = enabled ? 'On · ready on Instagram' : 'Off · paused';
}

/**
 * Shows the extension version from the manifest, so releases only bump it there.
 */
function showVersion() {
  const version = typeof chrome !== 'undefined' && chrome.runtime?.getManifest?.().version;
  dom.versionTag.textContent = version ? `v${version}` : '';
}

async function getStorageArea() {
  if (typeof chrome !== 'undefined' && chrome.storage) {
    return chrome.storage.sync || chrome.storage.local;
  }
  return null;
}

async function loadSettings() {
  try {
    const storage = await getStorageArea();
    const stored = storage ? await storage.get(DEFAULT_SETTINGS) : DEFAULT_SETTINGS;
    const settings = { ...DEFAULT_SETTINGS, ...stored };

    dom.toggleEnabled.checked = settings.enabled;
    applyEnabledState(settings.enabled);
    dom.toggleBadge.checked = settings.showResolutionBadge;
    dom.togglePostInfo.checked = settings.showPostInfo;
    dom.toggleZoom.checked = settings.wheelZoom;

    dom.transitionRadios.forEach(radio => {
      const isSelected = (radio.value === settings.transitionStyle) ||
                         (radio.value === 'flat' && settings.transitionStyle === 'slide');
      radio.checked = isSelected;
    });
  } catch (err) {
    console.warn('[Immerse Popup] Failed to load settings:', err);
  }
}

async function saveSetting(key, value) {
  try {
    const storage = await getStorageArea();
    if (storage) {
      await storage.set({ [key]: value });
    }

    // Broadcast update to all active Instagram tabs
    if (typeof chrome !== 'undefined' && chrome.tabs) {
      const tabs = await chrome.tabs.query({ url: '*://*.instagram.com/*' });
      for (const tab of tabs) {
        if (tab.id) {
          try {
            await chrome.tabs.sendMessage(tab.id, {
              type: 'SETTINGS_CHANGED',
              settings: { [key]: value }
            });
          } catch {
            // Tab might not have content script ready
          }
        }
      }
    }
  } catch (err) {
    console.error('[Immerse Popup] Failed to save setting:', err);
  }
}

function bindEvents() {
  dom.toggleEnabled.addEventListener('change', async (e) => {
    applyEnabledState(e.target.checked);
    await saveSetting('enabled', e.target.checked);
  });

  dom.toggleBadge.addEventListener('change', async (e) => {
    await saveSetting('showResolutionBadge', e.target.checked);
  });

  dom.togglePostInfo.addEventListener('change', async (e) => {
    await saveSetting('showPostInfo', e.target.checked);
  });

  dom.toggleZoom.addEventListener('change', async (e) => {
    await saveSetting('wheelZoom', e.target.checked);
  });


  dom.transitionRadios.forEach(radio => {
    radio.addEventListener('change', async (e) => {
      if (e.target.checked) {
        await saveSetting('transitionStyle', e.target.value);
      }
    });
  });
}

function bindTabs() {
  const tabBtns = document.querySelectorAll('.tab-btn');
  const tabPanes = document.querySelectorAll('.tab-pane');

  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-tab');
      tabBtns.forEach(b => {
        b.classList.remove('active');
        b.setAttribute('aria-selected', 'false');
      });
      tabPanes.forEach(p => p.classList.remove('active'));

      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');
      const targetPane = document.getElementById(`pane-${targetId}`);
      if (targetPane) {
        targetPane.classList.add('active');
      }
    });
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  showVersion();
  await loadSettings();
  bindEvents();
  bindTabs();
});
