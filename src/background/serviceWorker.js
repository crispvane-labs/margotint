/**
 * MargoTint — MV3 Background Service Worker
 * Initializes sanitized default settings on install and routes optional
 * user-assigned keyboard commands (all unassigned by default).
 */

import {
  DEFAULT_SETTINGS,
  LIMITS,
  loadSettings,
  saveSettings
} from '../shared/settingsSchema.js';

chrome.runtime.onInstalled.addListener(async () => {
  const existing = await loadSettings();
  await saveSettings({ ...DEFAULT_SETTINGS, ...existing });
});

async function queryLiveBounds() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    return tab?.id
      ? await chrome.tabs.sendMessage(tab.id, { type: 'MARGOTINT_GET_BOUNDS' })
      : null;
  } catch {
    return null;
  }
}

chrome.commands?.onCommand.addListener(async (command) => {
  const current = await loadSettings();
  if (command === 'toggle-rounded-background') {
    const nextBgOn = !current.roundedBackgroundEnabled;
    const currentOpacity = current.backgroundOpacityPct ?? 75;
    await saveSettings({
      roundedBackgroundEnabled: nextBgOn,
      maxFontSizeToBox: nextBgOn ? current.maxFontSizeToBox : false,
      backgroundOpacityPct: nextBgOn
        ? currentOpacity === 0
          ? 75
          : currentOpacity
        : 0
    });
    return;
  }

  if (command === 'increase-caption-size' || command === 'decrease-caption-size') {
    const live = await queryLiveBounds();
    const base = live?.effectiveFontSizePx ?? current.fontSizePx ?? 24;
    const delta =
      command === 'increase-caption-size'
        ? LIMITS.FONT_SIZE_STEP_PX
        : -LIMITS.FONT_SIZE_STEP_PX;
    const nextSize = Math.min(
      live?.maxFontSizePx ?? LIMITS.MAX_FONT_SIZE_PX,
      Math.max(LIMITS.MIN_FONT_SIZE_PX, base + delta)
    );
    await saveSettings({ fontSizePx: nextSize, maxFontSizeToBox: false });
  }
});
