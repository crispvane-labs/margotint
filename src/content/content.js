/**
 * MargoTint — YouTube Content Script Entrypoint (Slice 4)
 * Syncs zero-PII local settings, observes live YouTube video player dimensions
 * via ResizeObserver to clamp caption font size safely inside the video frame,
 * and responds to validated extension-internal bounds queries from the popup.
 */
(function (root) {
  'use strict';

  const STORAGE_KEY = 'margotint_settings_v1';
  const selectors = root.__MARGOTINT__?.selectors;
  const bounds = root.__MARGOTINT__?.captionBounds;
  const styler = root.__MARGOTINT__?.captionStyler;
  const resizableBox = root.__MARGOTINT__?.resizableBox;
  if (!styler || !bounds || !selectors) return;

  let latestSettings = {};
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
        const next = { ...stored, ...(latestSettings || {}), ...partial };
        latestSettings = next;
        applyCurrent();
        chrome.storage.local.set({ [STORAGE_KEY]: next });
      });
      return;
    }
    const next = { ...(latestSettings || {}), ...partial };
    latestSettings = next;
    applyCurrent();
  }

  function handleQuickPillAction(action) {
    if (action === 'toggle-bg') {
      const nextBgOn = latestSettings?.roundedBackgroundEnabled === false;
      const currentOpacity = latestSettings?.backgroundOpacityPct ?? 75;
      persistPartialSettings({
        roundedBackgroundEnabled: nextBgOn,
        maxFontSizeToBox: nextBgOn ? Boolean(latestSettings?.maxFontSizeToBox) : false,
        backgroundOpacityPct: nextBgOn
          ? currentOpacity === 0
            ? 75
            : currentOpacity
          : 0
      });
      return;
    }

    if (action === 'toggle-max-font') {
      const nextMax = !(
        latestSettings?.roundedBackgroundEnabled !== false &&
        latestSettings?.maxFontSizeToBox === true
      );
      const currentOpacity = latestSettings?.backgroundOpacityPct ?? 75;
      persistPartialSettings({
        roundedBackgroundEnabled: true,
        maxFontSizeToBox: nextMax,
        backgroundOpacityPct:
          nextMax && currentOpacity === 0 ? 75 : currentOpacity
      });
      return;
    }

    if (action === 'font-increase' || action === 'font-decrease') {
      const direction = action === 'font-increase' ? 1 : -1;
      const stepped = bounds.stepFontSizePx(
        latestSettings?.fontSizePx,
        direction,
        currentMaxFontSizePx
      );
      persistPartialSettings({
        fontSizePx: stepped.effectivePx,
        maxFontSizeToBox: false
      });
    }
  }

  function attachCaptionObserver(player) {
    if (!player || typeof MutationObserver !== 'function') return;
    const container =
      player.querySelector(selectors.CAPTION_WINDOW_CONTAINER) || player;
    if (container === observedCaptionContainer) return;

    if (captionMutationObserver) {
      captionMutationObserver.disconnect();
      captionMutationObserver = null;
    }

    observedCaptionContainer = container;
    captionMutationObserver = new MutationObserver(() => {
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
      latestSettings = result?.[STORAGE_KEY] || {};
      attachPlayerObserver();
    });
  }

  chrome?.storage?.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local' || !changes[STORAGE_KEY]) return;
    latestSettings = changes[STORAGE_KEY].newValue || {};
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
      const boxOn = latestSettings?.roundedBackgroundEnabled !== false;
      const fixedBoxPx =
        boxOn && resizableBox && player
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
        maxFontSizePx: currentMaxFontSizePx,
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
      const boxOn = latestSettings?.roundedBackgroundEnabled !== false;

      let fittedPx;
      if (boxOn && resizableBox && player) {
        const rect = player.getBoundingClientRect();
        const safeBox = resizableBox.sanitizeBox(latestSettings?.captionBox);
        const boxH = rect.height > 0 ? rect.height * safeBox.heightPct : 110;
        const maxSingleLinePx = resizableBox.computeMaxSingleLineFontPx(boxH);
        const minPx = bounds.BOUNDS.MIN_READABLE_FONT_SIZE_PX;
        fittedPx = Math.max(
          minPx,
          Math.min(maxSingleLinePx, Math.round(requestedPx))
        );
      } else {
        fittedPx = bounds.clampFontSizePx(requestedPx, currentMaxFontSizePx).effectivePx;
      }

      sendResponse({
        fittedPx,
        clamped: Number.isFinite(requestedPx) && fittedPx < requestedPx,
        minFontSizePx: bounds.BOUNDS.MIN_READABLE_FONT_SIZE_PX,
        maxFontSizePx: currentMaxFontSizePx
      });
      return false;
    }
    return false;
  });

  // Re-attach observer on YouTube SPA navigation, fullscreen, and resize
  const handleNavigation = () => {
    attachPlayerObserver();
    window.setTimeout(attachPlayerObserver, 400);
  };

  window.addEventListener('yt-navigate-finish', handleNavigation, { passive: true });
  window.addEventListener('yt-page-data-updated', handleNavigation, { passive: true });
  document.addEventListener('fullscreenchange', applyCurrent, { passive: true });
  window.addEventListener('resize', applyCurrent, { passive: true });

  // Watch for lazy player insertion on initial load
  if (typeof MutationObserver === 'function' && document.body) {
    const domObserver = new MutationObserver(() => {
      if (!observedPlayer || !document.contains(observedPlayer)) {
        attachPlayerObserver();
      }
    });
    domObserver.observe(document.body, { childList: true, subtree: true });
  }

  loadAndApply();
})(globalThis);
