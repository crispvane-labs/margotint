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

chrome.commands?.onCommand.addListener(async (command) => {
  const current = await loadSettings();
  if (command === 'toggle-rounded-background') {
    const nextBgOn = !current.roundedBackgroundEnabled;
    const currentOpacity = current.backgroundOpacityPct ?? 75;
    await saveSettings({
      roundedBackgroundEnabled: nextBgOn,
      backgroundOpacityPct: nextBgOn
        ? currentOpacity === 0
          ? 75
          : currentOpacity
        : 0
    });
    return;
  }

  if (command === 'increase-caption-size' || command === 'decrease-caption-size') {
    const base =
      typeof current.fontSizePx === 'number' ? current.fontSizePx : 24;
    const delta =
      command === 'increase-caption-size'
        ? LIMITS.FONT_SIZE_STEP_PX
        : -LIMITS.FONT_SIZE_STEP_PX;
    const nextSize = Math.min(
      LIMITS.MAX_FONT_SIZE_PX,
      Math.max(LIMITS.MIN_FONT_SIZE_PX, base + delta)
    );
    await saveSettings({ fontSizePx: nextSize, maxFontSizeToBox: false });
  }
});
