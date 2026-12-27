/**
 * MargoTint — Popup Controller (Slice 1)
 * Manages monochrome Light/Dark/Auto theme, active ✓ button prefixes,
 * top-right Settings toggle, Shortcut Mapping, and Boolean Help search.
 */

import {
  DEFAULT_CAPTION_BOX,
  DEFAULT_SETTINGS,
  LIMITS,
  OUTLINE_PRESET_COLORS,
  loadSettings,
  saveSettings
} from '../shared/settingsSchema.js';
import { compileSearchQuery } from '../shared/searchQueryParser.js';

const systemDarkQuery = window.matchMedia('(prefers-color-scheme: dark)');

let currentSettings = { ...DEFAULT_SETTINGS };
let activePrimaryView = 'controls'; // 'controls' | 'help'
let settingsOpen = false;
let liveFrameBounds = {
  minFontSizePx: LIMITS.MIN_FONT_SIZE_PX,
  maxFontSizePx: 48,
  syncedFromYouTube: false
};

// Elements
const navControls = document.getElementById('nav-controls');
const navHelp = document.getElementById('nav-help');
const btnSettingsToggle = document.getElementById('btn-settings-toggle');

const viewControls = document.getElementById('view-controls');
const viewSettings = document.getElementById('view-settings');
const viewHelp = document.getElementById('view-help');

const btnToggleEnabled = document.getElementById('btn-toggle-enabled');
const statusSummary = document.getElementById('status-summary');

const outlineThicknessRange = document.getElementById('outline-thickness-range');
const outlineThicknessValue = document.getElementById('outline-thickness-value');
const btnOutlineDecrease = document.getElementById('btn-outline-decrease');
const btnOutlineIncrease = document.getElementById('btn-outline-increase');
const outlineColorPicker = document.getElementById('outline-color-picker');
const outlineColorHex = document.getElementById('outline-color-hex');
const outlinePresetsContainer = document.getElementById('outline-presets');
const btnToggleRoundedBg = document.getElementById('btn-toggle-rounded-bg');
const btnResetBox = document.getElementById('btn-reset-box');
const fontSizeValue = document.getElementById('font-size-value');
const btnFontDecrease = document.getElementById('btn-font-decrease');
const btnFontIncrease = document.getElementById('btn-font-increase');
const btnFontReset = document.getElementById('btn-font-reset');
const fontBoundsNote = document.getElementById('font-bounds-note');
let presetButtons = [];

const themeButtons = Array.from(document.querySelectorAll('[data-theme-choice]'));
const btnToggleQuickControls = document.getElementById('btn-toggle-quick-controls');
const btnShortcutMapping = document.getElementById('btn-shortcut-mapping');
const shortcutFeedback = document.getElementById('shortcut-feedback');
const btnResetDefaults = document.getElementById('btn-reset-defaults');

const helpSearchInput = document.getElementById('help-search-input');
const helpItems = Array.from(document.querySelectorAll('.help-item'));
const helpEmptyState = document.getElementById('help-empty-state');

/**
 * Apply active/selected monochrome state and dynamic ✓ prefix without duplication.
 */
function setButtonActiveState(button, isActive, overrideBaseLabel) {
  if (!button) return;
  const baseLabel = overrideBaseLabel ?? button.dataset.baseLabel ?? button.textContent.replace(/^✓\s*/, '');
  button.dataset.baseLabel = baseLabel;
  button.classList.toggle('is-active', Boolean(isActive));
  button.setAttribute('aria-pressed', String(Boolean(isActive)));
  button.textContent = isActive ? `✓ ${baseLabel}` : baseLabel;
}

/**
 * Flash clicked ✓ confirmation briefly on stateless action buttons.
 */
function flashClickedConfirmation(button) {
  if (!button) return;
  setButtonActiveState(button, true);
  window.setTimeout(() => {
    setButtonActiveState(button, false);
  }, 900);
}

/**
 * Resolve effective theme ('light' | 'dark') from 'auto' | 'light' | 'dark'.
 */
function applyTheme(themeMode) {
  const effective =
    themeMode === 'auto'
      ? systemDarkQuery.matches
        ? 'dark'
        : 'light'
      : themeMode;
  document.body.dataset.theme = effective;

  for (const btn of themeButtons) {
    const isSelected = btn.dataset.themeChoice === themeMode;
    setButtonActiveState(btn, isSelected);
  }
}

/**
 * Render active view visibility and header button states.
 */
function renderViews() {
  viewControls.hidden = settingsOpen || activePrimaryView !== 'controls';
  viewHelp.hidden = settingsOpen || activePrimaryView !== 'help';
  viewSettings.hidden = !settingsOpen;

  setButtonActiveState(navControls, !settingsOpen && activePrimaryView === 'controls');
  setButtonActiveState(navHelp, !settingsOpen && activePrimaryView === 'help');
  setButtonActiveState(btnSettingsToggle, settingsOpen);
}

/**
 * Build monochrome preset colour buttons (safe DOM creation, zero innerHTML).
 */
function buildOutlinePresets() {
  if (!outlinePresetsContainer) return;
  outlinePresetsContainer.textContent = '';
  presetButtons = OUTLINE_PRESET_COLORS.map(({ label, hex }) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-preset';
    btn.dataset.presetHex = hex;
    btn.dataset.baseLabel = label;
    btn.setAttribute('aria-pressed', 'false');

    const dot = document.createElement('span');
    dot.className = 'swatch-dot';
    dot.style.backgroundColor = hex;
    dot.setAttribute('aria-hidden', 'true');

    const text = document.createElement('span');
    text.className = 'preset-label';
    text.textContent = label;

    btn.appendChild(dot);
    btn.appendChild(text);

    btn.addEventListener('click', async () => {
      currentSettings = await saveSettings({ outlineColor: hex });
      renderSettings();
    });

    outlinePresetsContainer.appendChild(btn);
    return btn;
  });
}

/**
 * Sync UI elements with currentSettings.
 */
function renderSettings() {
  applyTheme(currentSettings.themeMode);

  setButtonActiveState(
    btnToggleEnabled,
    currentSettings.enabled,
    currentSettings.enabled ? 'Active' : 'Paused'
  );

  setButtonActiveState(
    btnToggleRoundedBg,
    currentSettings.roundedBackgroundEnabled,
    currentSettings.roundedBackgroundEnabled ? 'On' : 'Off'
  );

  setButtonActiveState(
    btnToggleQuickControls,
    currentSettings.showOnPlayerQuickControls,
    currentSettings.showOnPlayerQuickControls ? 'Enabled' : 'Hidden'
  );

  // Outline thickness controls
  const thickness = currentSettings.outlineThicknessPx;
  outlineThicknessRange.value = String(thickness);
  outlineThicknessValue.textContent = `${thickness.toFixed(1)} px`;
  btnOutlineDecrease.disabled = thickness <= LIMITS.MIN_OUTLINE_THICKNESS_PX;
  btnOutlineIncrease.disabled = thickness >= LIMITS.MAX_OUTLINE_THICKNESS_PX;

  // Outline colour controls
  outlineColorPicker.value = currentSettings.outlineColor;
  outlineColorHex.textContent = currentSettings.outlineColor;
  for (const btn of presetButtons) {
    const isSelected = btn.dataset.presetHex === currentSettings.outlineColor;
    btn.classList.toggle('is-active', isSelected);
    btn.setAttribute('aria-pressed', String(isSelected));
    const labelSpan = btn.querySelector('.preset-label');
    if (labelSpan) {
      labelSpan.textContent = isSelected
        ? `✓ ${btn.dataset.baseLabel}`
        : btn.dataset.baseLabel;
    }
  }

  statusSummary.textContent = currentSettings.enabled
    ? `Styling active — Outline ${thickness.toFixed(1)}px (${currentSettings.outlineColor}), Rounded BG: ${currentSettings.roundedBackgroundEnabled ? 'On' : 'Off'}.`
    : 'Styling paused — native YouTube captions shown.';

  // Font size stepper & live frame bounds
  const minPx = liveFrameBounds.minFontSizePx;
  const maxPx = liveFrameBounds.maxFontSizePx;
  const rawSize = currentSettings.fontSizePx;
  const effectiveSize =
    typeof rawSize === 'number'
      ? Math.max(minPx, Math.min(maxPx, rawSize))
      : null;

  fontSizeValue.textContent =
    effectiveSize !== null ? `${effectiveSize} px` : 'Default';

  btnFontDecrease.disabled = effectiveSize !== null && effectiveSize <= minPx;
  btnFontIncrease.disabled = effectiveSize !== null && effectiveSize >= maxPx;
  setButtonActiveState(btnFontReset, effectiveSize === null, 'Auto Size');

  const sourceLabel = liveFrameBounds.syncedFromYouTube
    ? 'current video frame max'
    : 'default frame max — open YouTube to sync live limit';
  if (effectiveSize !== null && effectiveSize <= minPx) {
    fontBoundsNote.textContent = `Readability min reached (${minPx} px). Max: ${maxPx} px (${sourceLabel}).`;
  } else if (effectiveSize !== null && effectiveSize >= maxPx) {
    fontBoundsNote.textContent = `Video frame max reached (${maxPx} px). Min: ${minPx} px (readability floor).`;
  } else {
    fontBoundsNote.textContent = `Range: ${minPx} px (readability min) – ${maxPx} px (${sourceLabel}).`;
  }
}

/**
 * Query active YouTube tab for live video window frame font bounds.
 */
async function syncLiveYouTubeBounds() {
  if (!chrome?.tabs?.query || !chrome?.tabs?.sendMessage) return;
  try {
    const [activeTab] = await chrome.tabs.query({
      active: true,
      currentWindow: true
    });
    if (!activeTab?.id) return;
    const response = await chrome.tabs.sendMessage(activeTab.id, {
      type: 'MARGOTINT_GET_BOUNDS'
    });
    if (response && typeof response.maxFontSizePx === 'number') {
      liveFrameBounds = {
        minFontSizePx: response.minFontSizePx ?? LIMITS.MIN_FONT_SIZE_PX,
        maxFontSizePx: response.maxFontSizePx,
        syncedFromYouTube: true
      };
      renderSettings();
    }
  } catch {
    // Active tab is not a YouTube page or content script not yet attached
  }
}

/**
 * Filter Help items using the Boolean & operator search parser.
 */
function filterHelpTopics() {
  const query = helpSearchInput.value;
  const matcher = compileSearchQuery(query);
  let visibleCount = 0;

  for (const item of helpItems) {
    const text = `${item.dataset.helpTitle || ''} ${item.textContent || ''}`;
    const matched = matcher(text);
    item.hidden = !matched;
    if (matched) {
      visibleCount += 1;
    }
  }

  helpEmptyState.hidden = visibleCount > 0;
}

/**
 * Dismiss focused text inputs on outside tap or swipe.
 */
function setupOutsideInputDismissal() {
  const dismissIfOutside = (event) => {
    const active = document.activeElement;
    if (
      active &&
      (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA') &&
      !active.contains(event.target)
    ) {
      active.blur();
    }
  };
  document.addEventListener('pointerdown', dismissIfOutside);
  document.addEventListener('touchmove', dismissIfOutside, { passive: true });
}

async function init() {
  buildOutlinePresets();
  currentSettings = await loadSettings();
  renderSettings();
  renderViews();
  filterHelpTopics();
  setupOutsideInputDismissal();

  const updateThickness = async (nextVal) => {
    currentSettings = await saveSettings({ outlineThicknessPx: nextVal });
    renderSettings();
  };

  btnOutlineDecrease.addEventListener('click', async () => {
    flashClickedConfirmation(btnOutlineDecrease);
    await updateThickness(
      currentSettings.outlineThicknessPx - LIMITS.OUTLINE_THICKNESS_STEP_PX
    );
  });

  btnOutlineIncrease.addEventListener('click', async () => {
    flashClickedConfirmation(btnOutlineIncrease);
    await updateThickness(
      currentSettings.outlineThicknessPx + LIMITS.OUTLINE_THICKNESS_STEP_PX
    );
  });

  outlineThicknessRange.addEventListener('input', async () => {
    await updateThickness(Number.parseFloat(outlineThicknessRange.value));
  });

  outlineColorPicker.addEventListener('input', async () => {
    currentSettings = await saveSettings({
      outlineColor: outlineColorPicker.value
    });
    renderSettings();
  });

  btnToggleRoundedBg.addEventListener('click', async () => {
    currentSettings = await saveSettings({
      roundedBackgroundEnabled: !currentSettings.roundedBackgroundEnabled
    });
    renderSettings();
  });

  btnResetBox.addEventListener('click', async () => {
    flashClickedConfirmation(btnResetBox);
    currentSettings = await saveSettings({
      captionBox: { ...DEFAULT_CAPTION_BOX }
    });
    renderSettings();
  });

  const stepFontSize = async (direction) => {
    const minPx = liveFrameBounds.minFontSizePx;
    const maxPx = liveFrameBounds.maxFontSizePx;
    const base =
      typeof currentSettings.fontSizePx === 'number'
        ? Math.max(minPx, Math.min(maxPx, currentSettings.fontSizePx))
        : Math.min(maxPx, 24);
    const next = Math.max(
      minPx,
      Math.min(maxPx, base + direction * LIMITS.FONT_SIZE_STEP_PX)
    );
    currentSettings = await saveSettings({ fontSizePx: next });
    renderSettings();
  };

  btnFontDecrease.addEventListener('click', async () => {
    flashClickedConfirmation(btnFontDecrease);
    await stepFontSize(-1);
  });

  btnFontIncrease.addEventListener('click', async () => {
    flashClickedConfirmation(btnFontIncrease);
    await stepFontSize(1);
  });

  btnFontReset.addEventListener('click', async () => {
    currentSettings = await saveSettings({ fontSizePx: null });
    renderSettings();
  });

  syncLiveYouTubeBounds();

  chrome?.storage?.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local' || !changes.margotint_settings_v1?.newValue) return;
    currentSettings = changes.margotint_settings_v1.newValue;
    renderSettings();
  });

  systemDarkQuery.addEventListener('change', () => {
    if (currentSettings.themeMode === 'auto') {
      applyTheme('auto');
    }
  });

  navControls.addEventListener('click', () => {
    settingsOpen = false;
    activePrimaryView = 'controls';
    renderViews();
  });

  navHelp.addEventListener('click', () => {
    settingsOpen = false;
    activePrimaryView = 'help';
    renderViews();
  });

  btnSettingsToggle.addEventListener('click', () => {
    settingsOpen = !settingsOpen;
    renderViews();
  });

  btnToggleEnabled.addEventListener('click', async () => {
    currentSettings = await saveSettings({ enabled: !currentSettings.enabled });
    renderSettings();
  });

  for (const btn of themeButtons) {
    btn.addEventListener('click', async () => {
      const choice = btn.dataset.themeChoice;
      currentSettings = await saveSettings({ themeMode: choice });
      renderSettings();
    });
  }

  btnToggleQuickControls.addEventListener('click', async () => {
    currentSettings = await saveSettings({
      showOnPlayerQuickControls: !currentSettings.showOnPlayerQuickControls
    });
    renderSettings();
  });

  btnShortcutMapping.addEventListener('click', async () => {
    flashClickedConfirmation(btnShortcutMapping);
    if (chrome?.tabs?.create) {
      try {
        await chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
        shortcutFeedback.hidden = true;
        return;
      } catch {
        // Fall through to inline guidance
      }
    }
    shortcutFeedback.textContent =
      'Open chrome://extensions/shortcuts in Chrome to assign custom shortcuts.';
    shortcutFeedback.hidden = false;
  });

  btnResetDefaults.addEventListener('click', async () => {
    flashClickedConfirmation(btnResetDefaults);
    currentSettings = await saveSettings({ ...DEFAULT_SETTINGS });
    renderSettings();
  });

  helpSearchInput.addEventListener('input', filterHelpTopics);
}

init();
