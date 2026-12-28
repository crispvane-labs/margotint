/**
 * MargoTint — YouTube Content Script Entrypoint
 * Syncs sanitized zero-PII local settings, observes live YouTube video player
 * dimensions and caption container replacements, and responds to validated
 * extension-internal bounds/font-size queries from the popup and service worker.
 */
(function (root) {
  'use strict';

  const STORAGE_KEY = 'margotint_settings_v1';
  const selectors = root.__MARGOTINT__?.selectors;
  const settingsGuard = root.__MARGOTINT__?.settingsGuard;
  const bounds = root.__MARGOTINT__?.captionBounds;
  const styler = root.__MARGOTINT__?.captionStyler;
  const resizableBox = root.__MARGOTINT__?.resizableBox;
  if (!styler || !bounds || !selectors || !settingsGuard) return;

  function sanitizeIncoming(raw) {
    return settingsGuard.sanitizeSettings(raw);
  }

  let latestSettings = sanitizeIncoming({});
  let observedPlayer = null;
  let resizeObserver = null;
  let captionMutationObserver = null;
  let observedCaptionContainer = null;
  let currentMaxFontSizePx = bounds.BOUNDS.FALLBACK_MAX_FONT_SIZE_PX;
  let lastPlayerWidth = 0;
  let lastPlayerHeight = 0;

  function findActivePlayer() {
    const players = document.querySelectorAll(selectors.PLAYER_CONTAINER);
    for (const el of players) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        return el;
      }
    }
    return players[0] || null;
  }

  function measurePlayerBounds() {
    const player = findActivePlayer();
    if (player) {
      const rect = player.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        lastPlayerWidth = Math.round(rect.width);
        lastPlayerHeight = Math.round(rect.height);
        currentMaxFontSizePx = bounds.computeMaxFontSizePx(
          lastPlayerWidth,
          lastPlayerHeight
        );
        return;
      }
    }
    lastPlayerWidth = 0;
    lastPlayerHeight = 0;
    currentMaxFontSizePx = bounds.BOUNDS.FALLBACK_MAX_FONT_SIZE_PX;
  }

  function persistPartialSettings(partial) {
    if (chrome?.storage?.local) {
      chrome.storage.local.get(STORAGE_KEY, (result) => {
        if (chrome.runtime?.lastError) return;
        const stored = result?.[STORAGE_KEY] || {};
        const next = sanitizeIncoming({
          ...(latestSettings || {}),
          ...stored,
          ...partial
        });
        latestSettings = next;
        applyCurrent();
        chrome.storage.local.set({ [STORAGE_KEY]: next });
      });
      return;
    }
    const next = sanitizeIncoming({ ...(latestSettings || {}), ...partial });
    latestSettings = next;
    applyCurrent();
  }

  function detachCaptionObserver() {
    captionMutationObserver?.disconnect();
    captionMutationObserver = null;
    observedCaptionContainer = null;
  }

  function attachCaptionObserver(player) {
    if (!player || typeof MutationObserver !== 'function') return;
    const container =
      player.querySelector(selectors.CAPTION_WINDOW_CONTAINER) || player;
    if (container === observedCaptionContainer) return;

    detachCaptionObserver();
    observedCaptionContainer = container;
    captionMutationObserver = new MutationObserver(() => {
      attachCaptionObserver(player);
      if (resizableBox) {
        resizableBox.syncResizableBox(document, player, latestSettings, {
          onCommit: (nextBox) => persistPartialSettings({ captionBox: nextBox })
        });
      }
    });
    captionMutationObserver.observe(container, {
      childList: true,
      subtree: true,
      characterData: true
    });
  }

  function isBoxActive() {
    return (
      latestSettings?.enabled !== false &&
      latestSettings?.roundedBackgroundEnabled !== false
    );
  }

  function getUsableMaxFontPx(player) {
    if (!isBoxActive() || !resizableBox || !player) return currentMaxFontSizePx;
    const rect = player.getBoundingClientRect();
    const safeBox = resizableBox.sanitizeBox(latestSettings?.captionBox);
    const boxH = rect.height > 0 ? rect.height * safeBox.heightPct : 110;
    return Math.max(
      bounds.BOUNDS.MIN_READABLE_FONT_SIZE_PX,
      Math.min(
        bounds.BOUNDS.ABSOLUTE_MAX_FONT_SIZE_PX,
        resizableBox.computeMaxSingleLineFontPx(boxH)
      )
    );
  }

  function applyCurrent() {
    measurePlayerBounds();
    const player = findActivePlayer();
    const applied = styler.applyCaptionSettings(document, latestSettings, {
      maxFontSizePx: currentMaxFontSizePx
    });
    if (resizableBox) {
      resizableBox.syncResizableBox(document, player, latestSettings, {
        onCommit: (nextBox) => persistPartialSettings({ captionBox: nextBox })
      });
    }
    attachCaptionObserver(player);
    return applied;
  }

  function attachPlayerObserver() {
    const player = findActivePlayer();
    if (player === observedPlayer) {
      return;
    }

    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }

    observedPlayer = player;
    if (player && typeof ResizeObserver === 'function') {
      resizeObserver = new ResizeObserver(() => {
        applyCurrent();
      });
      resizeObserver.observe(player);
    }
    applyCurrent();
  }

  function loadAndApply() {
    if (!chrome?.storage?.local) {
      attachPlayerObserver();
      return;
    }
    chrome.storage.local.get(STORAGE_KEY, (result) => {
      if (chrome.runtime?.lastError) return;
      latestSettings = sanitizeIncoming(result?.[STORAGE_KEY] || {});
      attachPlayerObserver();
    });
  }

  chrome?.storage?.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local' || !changes[STORAGE_KEY]) return;
    latestSettings = sanitizeIncoming(changes[STORAGE_KEY].newValue || {});
    applyCurrent();
  });

  // Strict sender validation (Microsoft SDL MV3 message-sender boundary)
  chrome?.runtime?.onMessage.addListener((message, sender, sendResponse) => {
    if (sender?.id !== chrome.runtime.id) {
      return false;
    }
    if (message?.type === 'MARGOTINT_GET_BOUNDS') {
      const applied = applyCurrent();
      const player = findActivePlayer();
      const fixedBoxPx =
        isBoxActive() && resizableBox && player
          ? resizableBox.applyFixedBoxFontSize(
              document,
              player,
              latestSettings?.captionBox,
              latestSettings?.maxFontSizeToBox === true,
              latestSettings?.fontSizePx
            )
          : null;
      sendResponse({
        minFontSizePx: bounds.BOUNDS.MIN_READABLE_FONT_SIZE_PX,
        maxFontSizePx: getUsableMaxFontPx(player),
        effectiveFontSizePx: fixedBoxPx ?? applied.effectiveFontSizePx ?? null,
        playerWidth: lastPlayerWidth,
        playerHeight: lastPlayerHeight
      });
      return false;
    }
    if (message?.type === 'MARGOTINT_APPLY_FONT_SIZE') {
      measurePlayerBounds();
      const player = findActivePlayer();
      const requestedPx = Number(message.requestedPx);
      const maxPx = getUsableMaxFontPx(player);
      const minPx = bounds.BOUNDS.MIN_READABLE_FONT_SIZE_PX;

      const fittedPx = !Number.isFinite(requestedPx)
        ? typeof latestSettings?.fontSizePx === 'number'
          ? latestSettings.fontSizePx
          : bounds.BOUNDS.DEFAULT_BASE_FONT_SIZE_PX
        : bounds.clampFontSizePx(requestedPx, maxPx).effectivePx;

      sendResponse({
        fittedPx,
        clamped: Number.isFinite(requestedPx) && fittedPx < requestedPx,
        minFontSizePx: minPx,
        maxFontSizePx: maxPx
      });
      return false;
    }
    return false;
  });

  const handleNavigation = () => {
    attachPlayerObserver();
    window.setTimeout(attachPlayerObserver, 400);
  };

  window.addEventListener('yt-navigate-finish', handleNavigation, { passive: true });
  window.addEventListener('yt-page-data-updated', handleNavigation, { passive: true });
  document.addEventListener('fullscreenchange', applyCurrent, { passive: true });
  window.addEventListener('resize', applyCurrent, { passive: true });

  if (typeof MutationObserver === 'function' && document.body) {
    const domObserver = new MutationObserver(() => {
      if (!observedPlayer || !document.contains(observedPlayer)) {
        attachPlayerObserver();
      }
      if (observedCaptionContainer && !observedCaptionContainer.isConnected) {
        detachCaptionObserver();
        applyCurrent();
      }
    });
    domObserver.observe(document.body, { childList: true, subtree: true });
  }

  loadAndApply();
})(globalThis);
