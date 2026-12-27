/**
 * MargoTint — YouTube Content Script Entrypoint (Slice 2)
 * Syncs zero-PII local settings from chrome.storage.local and persists styling
 * across YouTube SPA navigations.
 */
(function (root) {
  'use strict';

  const STORAGE_KEY = 'margotint_settings_v1';
  const styler = root.__MARGOTINT__?.captionStyler;
  if (!styler) return;

  let latestSettings = null;

  function applyCurrent() {
    styler.applyCaptionSettings(document, latestSettings || {});
  }

  function loadAndApply() {
    if (!chrome?.storage?.local) {
      applyCurrent();
      return;
    }
    chrome.storage.local.get(STORAGE_KEY, (result) => {
      if (chrome.runtime?.lastError) return;
      latestSettings = result?.[STORAGE_KEY] || {};
      applyCurrent();
    });
  }

  chrome?.storage?.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local' || !changes[STORAGE_KEY]) return;
    latestSettings = changes[STORAGE_KEY].newValue || {};
    applyCurrent();
  });

  // Re-ensure style node persists across YouTube SPA page transitions
  window.addEventListener('yt-navigate-finish', applyCurrent, { passive: true });
  window.addEventListener('yt-page-data-updated', applyCurrent, { passive: true });

  loadAndApply();
})(globalThis);
