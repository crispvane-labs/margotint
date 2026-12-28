/**
 * MargoTint — Unified Popup Controller
 * Manages monochrome Light/Dark/Auto theme, active ✓ button prefixes,
 * unified Background & Box, Font & Size, and Outline & Edge controls
 * (including Outline None), Shortcut Mapping, and Boolean Help search.
 */

import {
  BACKGROUND_OPACITIES_PCT,
  CAPTION_COLORS,
  CHARACTER_EDGE_STYLES,
  DEFAULT_CAPTION_BOX,
  DEFAULT_SETTINGS,
  FONT_FAMILIES,
  FONT_OPACITIES_PCT,
  LIMITS,
  OUTLINE_PRESET_COLORS,
  loadSettings,
  nudgeCaptionBox,
  sanitizeSettings,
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

// Header & view elements
const navControls = document.getElementById('nav-controls');
const navHelp = document.getElementById('nav-help');
const btnSettingsToggle = document.getElementById('btn-settings-toggle');

const viewControls = document.getElementById('view-controls');
const viewSettings = document.getElementById('view-settings');
const viewHelp = document.getElementById('view-help');

// Master toggle
const btnToggleEnabled = document.getElementById('btn-toggle-enabled');
const statusSummary = document.getElementById('status-summary');

// Background & Box controls
const bgColorSelect = document.getElementById('bg-color-select');
const bgOpacitySelect = document.getElementById('bg-opacity-select');
const btnToggleRoundedBg = document.getElementById('btn-toggle-rounded-bg');
const btnResetBox = document.getElementById('btn-reset-box');
const btnMaxFontBox = document.getElementById('btn-max-font-box');
const boxNudgeButtons = Array.from(document.querySelectorAll('[data-box-nudge]'));
const windowColorSelect = document.getElementById('window-color-select');
const windowOpacitySelect = document.getElementById('window-opacity-select');

// Font & Size controls
const fontColorSelect = document.getElementById('font-color-select');
const fontFamilySelect = document.getElementById('font-family-select');
const fontOpacitySelect = document.getElementById('font-opacity-select');
const fontSizeValue = document.getElementById('font-size-value');
const fontSizeInput = document.getElementById('font-size-input');
const fontBoundsNote = document.getElementById('font-bounds-note');
let fontSizeDirty = false;
let boundsSyncId = null;
let lastAutoClampMessage = '';

// Outline & Edge controls
const edgeStyleSelect = document.getElementById('edge-style-select');
const outlineColorPicker = document.getElementById('outline-color-picker');
const outlineColorHex = document.getElementById('outline-color-hex');
const outlinePresetsContainer = document.getElementById('outline-presets');
const outlineThicknessRange = document.getElementById('outline-thickness-range');
const outlineThicknessValue = document.getElementById('outline-thickness-value');
const btnOutlineDecrease = document.getElementById('btn-outline-decrease');
const btnOutlineIncrease = document.getElementById('btn-outline-increase');
let presetButtons = [];

// Settings & Help elements
const themeButtons = Array.from(document.querySelectorAll('[data-theme-choice]'));
const btnShortcutMapping = document.getElementById('btn-shortcut-mapping');
const shortcutFeedback = document.getElementById('shortcut-feedback');
const btnResetDefaults = document.getElementById('btn-reset-defaults');

const helpSearchInput = document.getElementById('help-search-input');
const helpItems = Array.from(document.querySelectorAll('.help-item'));
const helpEmptyState = document.getElementById('help-empty-state');

function setButtonActiveState(button, isActive, overrideBaseLabel) {
  if (!button) return;
  const baseLabel =
    overrideBaseLabel ??
    button.dataset.baseLabel ??
    button.textContent.replace(/^✓\s*/, '');
  button.dataset.baseLabel = baseLabel;
  button.classList.toggle('is-active', Boolean(isActive));
  button.setAttribute('aria-pressed', String(Boolean(isActive)));
  button.textContent = isActive ? `✓ ${baseLabel}` : baseLabel;
}

function flashClickedConfirmation(button) {
  if (!button) return;
  const baseLabel = button.dataset.baseLabel;
  button.classList.add('is-active');
  button.textContent = `✓ ${baseLabel}`;
  window.setTimeout(() => {
    button.classList.remove('is-active');
    button.textContent = baseLabel;
  }, 900);
}

function applyTheme(themeMode) {
  const effective =
    themeMode === 'auto'
      ? systemDarkQuery.matches
        ? 'dark'
        : 'light'
      : themeMode;
  document.body.dataset.theme = effective;

  for (const btn of themeButtons) {
    setButtonActiveState(btn, btn.dataset.themeChoice === themeMode);
  }
}

function renderViews() {
  viewControls.hidden = settingsOpen || activePrimaryView !== 'controls';
  viewHelp.hidden = settingsOpen || activePrimaryView !== 'help';
  viewSettings.hidden = !settingsOpen;

  setButtonActiveState(navControls, !settingsOpen && activePrimaryView === 'controls');
  setButtonActiveState(navHelp, !settingsOpen && activePrimaryView === 'help');
  setButtonActiveState(btnSettingsToggle, settingsOpen);
}

function populateSelect(selectEl, items) {
  if (!selectEl) return;
  selectEl.textContent = '';
  for (const item of items) {
    const opt = document.createElement('option');
    opt.value = String(item.value);
    opt.textContent = item.label;
    selectEl.appendChild(opt);
  }
}

function buildDropdownControls() {
  populateSelect(bgColorSelect, CAPTION_COLORS);
  populateSelect(
    bgOpacitySelect,
    BACKGROUND_OPACITIES_PCT.map((n) => ({ value: n, label: `${n}%` }))
  );
  populateSelect(windowColorSelect, CAPTION_COLORS);
  populateSelect(
    windowOpacitySelect,
    BACKGROUND_OPACITIES_PCT.map((n) => ({ value: n, label: `${n}%` }))
  );
  populateSelect(fontColorSelect, CAPTION_COLORS);
  populateSelect(fontFamilySelect, FONT_FAMILIES);
  populateSelect(
    fontOpacitySelect,
    FONT_OPACITIES_PCT.map((n) => ({ value: n, label: `${n}%` }))
  );
  populateSelect(edgeStyleSelect, CHARACTER_EDGE_STYLES);
}

/**
 * Build Outline preset buttons starting with "None" immediately to the left of "Black".
 */
function buildOutlinePresets() {
  if (!outlinePresetsContainer) return;
  outlinePresetsContainer.textContent = '';
  presetButtons = OUTLINE_PRESET_COLORS.map(({ label, hex }) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-preset';
    btn.dataset.presetHex = hex ?? 'NONE';
    btn.dataset.baseLabel = label;
    btn.setAttribute('aria-pressed', 'false');

    if (hex !== null) {
      const dot = document.createElement('span');
      dot.className = 'swatch-dot';
      dot.style.backgroundColor = hex;
      dot.setAttribute('aria-hidden', 'true');
      btn.appendChild(dot);
    }

    const text = document.createElement('span');
    text.className = 'preset-label';
    text.textContent = label;
    btn.appendChild(text);

    btn.addEventListener('click', async () => {
      if (hex === null) {
        currentSettings = await saveSettings({ outlineEnabled: false });
      } else {
        const nextThickness =
          currentSettings.outlineThicknessPx > 0
            ? currentSettings.outlineThicknessPx
            : DEFAULT_SETTINGS.outlineThicknessPx;
        currentSettings = await saveSettings({
          outlineEnabled: true,
          outlineColor: hex,
          outlineThicknessPx: nextThickness
        });
      }
      renderSettings();
    });

    outlinePresetsContainer.appendChild(btn);
    return btn;
  });
}

function renderSettings() {
  applyTheme(currentSettings.themeMode);

  setButtonActiveState(
    btnToggleEnabled,
    currentSettings.enabled,
    currentSettings.enabled ? 'Active' : 'Paused'
  );

  // Background & Box
  bgColorSelect.value = currentSettings.backgroundColor;
  bgOpacitySelect.value = String(currentSettings.backgroundOpacityPct);
  setButtonActiveState(
    btnToggleRoundedBg,
    currentSettings.roundedBackgroundEnabled,
    currentSettings.roundedBackgroundEnabled ? 'On' : 'Off'
  );
  const maxBoxActive =
    currentSettings.roundedBackgroundEnabled && currentSettings.maxFontSizeToBox;
  setButtonActiveState(btnMaxFontBox, maxBoxActive, 'Max Font Size');
  for (const btn of boxNudgeButtons) {
    btn.disabled = !currentSettings.roundedBackgroundEnabled;
  }
  windowColorSelect.value = currentSettings.windowColor;
  windowOpacitySelect.value = String(currentSettings.windowOpacityPct);

  // Font & Size
  fontColorSelect.value = currentSettings.fontColor;
  fontFamilySelect.value = currentSettings.fontFamily;
  fontOpacitySelect.value = String(currentSettings.fontOpacityPct);

  const minPx = liveFrameBounds.minFontSizePx;
  const maxPx = liveFrameBounds.maxFontSizePx;
  const rawSize = currentSettings.fontSizePx;
  const effectiveSize =
    typeof rawSize === 'number'
      ? Math.max(minPx, Math.min(maxPx, rawSize))
      : null;

  fontSizeValue.textContent = maxBoxActive
    ? 'Max (Box)'
    : effectiveSize !== null
      ? `${effectiveSize} px`
      : 'Default';

  if (document.activeElement !== fontSizeInput) {
    fontSizeInput.value =
      !maxBoxActive && effectiveSize !== null ? String(effectiveSize) : '';
  }

  const sourceLabel = liveFrameBounds.syncedFromYouTube
    ? 'current video max'
    : 'default frame max — open YouTube to sync live limit';
  if (lastAutoClampMessage) {
    fontBoundsNote.textContent = lastAutoClampMessage;
  } else if (effectiveSize !== null && effectiveSize <= minPx) {
    fontBoundsNote.textContent = `Readability min reached (${minPx} px). Max: ${maxPx} px (${sourceLabel}).`;
  } else if (effectiveSize !== null && effectiveSize >= maxPx) {
    fontBoundsNote.textContent = `Current video max reached (${maxPx} px). Min: ${minPx} px (readability floor).`;
  } else {
    fontBoundsNote.textContent = `Range: ${minPx} px (readability min) – ${maxPx} px (${sourceLabel}).`;
  }

  // Outline & Edge
  edgeStyleSelect.value = currentSettings.characterEdgeStyle;
  const outlineOn =
    currentSettings.outlineEnabled && currentSettings.outlineThicknessPx > 0;
  const thickness = outlineOn ? currentSettings.outlineThicknessPx : 0;

  outlineThicknessRange.value = String(thickness);
  outlineThicknessValue.textContent = outlineOn
    ? `${currentSettings.outlineThicknessPx.toFixed(1)} px`
    : 'Off';
  btnOutlineDecrease.disabled = !outlineOn;
  btnOutlineIncrease.disabled =
    outlineOn && currentSettings.outlineThicknessPx >= LIMITS.MAX_OUTLINE_THICKNESS_PX;

  outlineColorPicker.value = currentSettings.outlineColor;
  outlineColorHex.textContent = outlineOn ? currentSettings.outlineColor : 'None';

  for (const btn of presetButtons) {
    const isNoneBtn = btn.dataset.presetHex === 'NONE';
    const isSelected = isNoneBtn
      ? !outlineOn
      : outlineOn && btn.dataset.presetHex === currentSettings.outlineColor;
    btn.classList.toggle('is-active', isSelected);
    btn.setAttribute('aria-pressed', String(isSelected));
    const labelSpan = btn.querySelector('.preset-label');
    if (labelSpan) {
      labelSpan.textContent = isSelected
        ? `✓ ${btn.dataset.baseLabel}`
        : btn.dataset.baseLabel;
    }
  }

  const outlineSummary = outlineOn
    ? `${currentSettings.outlineThicknessPx.toFixed(1)}px (${currentSettings.outlineColor})`
    : 'Off';
  statusSummary.textContent = currentSettings.enabled
    ? `Active — Outline: ${outlineSummary}, Box: ${currentSettings.roundedBackgroundEnabled ? 'On' : 'Off'} (${currentSettings.backgroundOpacityPct}%).`
    : 'Styling paused — native YouTube captions shown.';
}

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
    // Active tab is not YouTube or content script not attached yet
  }
}

function filterHelpTopics() {
  const matcher = compileSearchQuery(helpSearchInput.value);
  let visibleCount = 0;

  for (const item of helpItems) {
    const text = `${item.dataset.helpTitle || ''} ${item.textContent || ''}`;
    const matched = matcher(text);
    item.hidden = !matched;
    if (matched) visibleCount += 1;
  }

  helpEmptyState.hidden = visibleCount > 0;
}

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
  buildDropdownControls();
  buildOutlinePresets();
  currentSettings = await loadSettings();
  renderSettings();
  renderViews();
  filterHelpTopics();
  setupOutsideInputDismissal();

  systemDarkQuery.addEventListener('change', () => {
    if (currentSettings.themeMode === 'auto') applyTheme('auto');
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

  // Background & Box listeners
  bgColorSelect.addEventListener('change', async () => {
    currentSettings = await saveSettings({ backgroundColor: bgColorSelect.value });
    renderSettings();
  });

  bgOpacitySelect.addEventListener('change', async () => {
    currentSettings = await saveSettings({
      backgroundOpacityPct: Number(bgOpacitySelect.value)
    });
    renderSettings();
  });

  btnToggleRoundedBg.addEventListener('click', async () => {
    const nextBgOn = !currentSettings.roundedBackgroundEnabled;
    currentSettings = await saveSettings({
      roundedBackgroundEnabled: nextBgOn,
      maxFontSizeToBox: nextBgOn ? currentSettings.maxFontSizeToBox : false,
      backgroundOpacityPct: nextBgOn
        ? currentSettings.backgroundOpacityPct === 0
          ? 75
          : currentSettings.backgroundOpacityPct
        : 0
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

  for (const btn of boxNudgeButtons) {
    btn.addEventListener('click', async () => {
      currentSettings = await saveSettings({
        captionBox: nudgeCaptionBox(currentSettings.captionBox, btn.dataset.boxNudge)
      });
      renderSettings();
    });
  }

  btnMaxFontBox.addEventListener('click', async () => {
    const nextMax = !(
      currentSettings.roundedBackgroundEnabled && currentSettings.maxFontSizeToBox
    );
    currentSettings = await saveSettings({
      roundedBackgroundEnabled: true,
      maxFontSizeToBox: nextMax,
      backgroundOpacityPct:
        nextMax && currentSettings.backgroundOpacityPct === 0
          ? 75
          : currentSettings.backgroundOpacityPct
    });
    renderSettings();
  });

  windowColorSelect.addEventListener('change', async () => {
    currentSettings = await saveSettings({ windowColor: windowColorSelect.value });
    renderSettings();
  });

  windowOpacitySelect.addEventListener('change', async () => {
    currentSettings = await saveSettings({
      windowOpacityPct: Number(windowOpacitySelect.value)
    });
    renderSettings();
  });

  // Font & Size listeners
  fontColorSelect.addEventListener('change', async () => {
    currentSettings = await saveSettings({ fontColor: fontColorSelect.value });
    renderSettings();
  });

  fontFamilySelect.addEventListener('change', async () => {
    currentSettings = await saveSettings({ fontFamily: fontFamilySelect.value });
    renderSettings();
  });

  fontOpacitySelect.addEventListener('change', async () => {
    currentSettings = await saveSettings({
      fontOpacityPct: Number(fontOpacitySelect.value)
    });
    renderSettings();
  });

  const commitFontSizeInput = async () => {
    if (!fontSizeDirty) return;
    fontSizeDirty = false;
    const digitsOnly = fontSizeInput.value.replace(/[^0-9]/g, '');
    fontSizeInput.value = digitsOnly;

    if (digitsOnly.length === 0) {
      lastAutoClampMessage = '';
      currentSettings = await saveSettings({
        fontSizePx: null,
        maxFontSizeToBox: false
      });
      renderSettings();
      return;
    }

    const enteredPx = Number.parseInt(digitsOnly, 10);
    const minPx = liveFrameBounds.minFontSizePx;
    let resolvedPx = Math.max(minPx, Math.min(liveFrameBounds.maxFontSizePx, enteredPx));
    let clampedForBox = enteredPx > resolvedPx;

    // Ask active YouTube tab to test exact box fit so text never overflows the box
    if (chrome?.tabs?.query && chrome?.tabs?.sendMessage) {
      try {
        const [activeTab] = await chrome.tabs.query({
          active: true,
          currentWindow: true
        });
        if (activeTab?.id) {
          const resp = await chrome.tabs.sendMessage(activeTab.id, {
            type: 'MARGOTINT_APPLY_FONT_SIZE',
            requestedPx: enteredPx
          });
          if (resp && typeof resp.fittedPx === 'number') {
            resolvedPx = resp.fittedPx;
            clampedForBox = Boolean(resp.clamped);
            liveFrameBounds = {
              minFontSizePx: resp.minFontSizePx ?? minPx,
              maxFontSizePx: resp.maxFontSizePx ?? liveFrameBounds.maxFontSizePx,
              syncedFromYouTube: true
            };
          }
        }
      } catch {
        // Fallback to local frame bounds when not on a YouTube tab
      }
    }

    lastAutoClampMessage = clampedForBox
      ? `Auto-adjusted to ${resolvedPx} px (max font size that fits inside the box).`
      : '';

    fontSizeInput.value = String(resolvedPx);
    currentSettings = await saveSettings({
      fontSizePx: resolvedPx,
      maxFontSizeToBox: false
    });
    renderSettings();
  };

  fontSizeInput.addEventListener('input', () => {
    fontSizeDirty = true;
    const cleaned = fontSizeInput.value.replace(/[^0-9]/g, '');
    if (fontSizeInput.value !== cleaned) {
      fontSizeInput.value = cleaned;
    }
  });

  fontSizeInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      fontSizeInput.blur();
    }
  });

  fontSizeInput.addEventListener('blur', () => {
    commitFontSizeInput();
  });

  // Outline & Edge listeners
  edgeStyleSelect.addEventListener('change', async () => {
    currentSettings = await saveSettings({
      characterEdgeStyle: edgeStyleSelect.value
    });
    renderSettings();
  });

  const updateThickness = async (nextVal) => {
    const clamped = Math.max(
      LIMITS.MIN_OUTLINE_THICKNESS_PX,
      Math.min(LIMITS.MAX_OUTLINE_THICKNESS_PX, nextVal)
    );
    currentSettings = await saveSettings({
      outlineEnabled: clamped > 0,
      outlineThicknessPx: clamped
    });
    renderSettings();
  };

  btnOutlineDecrease.addEventListener('click', async () => {
    flashClickedConfirmation(btnOutlineDecrease);
    const currentVal = currentSettings.outlineEnabled
      ? currentSettings.outlineThicknessPx
      : 0;
    await updateThickness(currentVal - LIMITS.OUTLINE_THICKNESS_STEP_PX);
  });

  btnOutlineIncrease.addEventListener('click', async () => {
    flashClickedConfirmation(btnOutlineIncrease);
    const currentVal = currentSettings.outlineEnabled
      ? currentSettings.outlineThicknessPx
      : 0;
    await updateThickness(currentVal + LIMITS.OUTLINE_THICKNESS_STEP_PX);
  });

  outlineThicknessRange.addEventListener('input', async () => {
    await updateThickness(Number.parseFloat(outlineThicknessRange.value));
  });

  outlineColorPicker.addEventListener('input', async () => {
    const nextThickness =
      currentSettings.outlineThicknessPx > 0
        ? currentSettings.outlineThicknessPx
        : DEFAULT_SETTINGS.outlineThicknessPx;
    currentSettings = await saveSettings({
      outlineEnabled: true,
      outlineColor: outlineColorPicker.value,
      outlineThicknessPx: nextThickness
    });
    renderSettings();
  });

  // Settings & Help listeners
  for (const btn of themeButtons) {
    btn.addEventListener('click', async () => {
      currentSettings = await saveSettings({ themeMode: btn.dataset.themeChoice });
      renderSettings();
    });
  }

  btnShortcutMapping.addEventListener('click', async () => {
    flashClickedConfirmation(btnShortcutMapping);
    if (chrome?.tabs?.create) {
      try {
        await chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
        shortcutFeedback.hidden = true;
        return;
      } catch {
        // Fall through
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

  chrome?.storage?.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local' || !changes.margotint_settings_v1) return;
    currentSettings = sanitizeSettings(changes.margotint_settings_v1.newValue);
    renderSettings();
    window.clearTimeout(boundsSyncId);
    boundsSyncId = window.setTimeout(syncLiveYouTubeBounds, 100);
  });

  syncLiveYouTubeBounds();
}

init();
