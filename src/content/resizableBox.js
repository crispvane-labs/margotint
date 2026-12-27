/**
 * MargoTint — Interactive Resizable Caption Box & Auto-Fill Text Engine (Slice 7)
 *
 * Converts the rounded caption background into an edge-resizable box clamped
 * strictly to the current YouTube video window frame, with double-headed arrow
 * resize cursors on every border and dynamic binary-search font scaling so
 * caption text auto-fills 100% of the box.
 */
(function (root) {
  'use strict';

  const ns = (root.__MARGOTINT__ = root.__MARGOTINT__ || {});
  const OVERLAY_ID = 'margotint-resize-overlay';

  const DEFAULT_BOX = Object.freeze({
    leftPct: 0.15,
    topPct: 0.72,
    widthPct: 0.7,
    heightPct: 0.22
  });

  const BOX_LIMITS = Object.freeze({
    MIN_WIDTH_PX: 120,
    MIN_HEIGHT_PX: 44,
    MIN_AUTO_FONT_PX: 10,
    MAX_AUTO_FONT_PX: 240,
    BOX_PADDING_X_PX: 24,
    BOX_PADDING_Y_PX: 14
  });

  const EDGE_CURSORS = Object.freeze({
    n: 'ns-resize',
    s: 'ns-resize',
    e: 'ew-resize',
    w: 'ew-resize',
    nw: 'nwse-resize',
    se: 'nwse-resize',
    ne: 'nesw-resize',
    sw: 'nesw-resize'
  });

  let overlayHost = null;
  let overlayFrame = null;
  let activeDrag = null;
  let latestBox = { ...DEFAULT_BOX };
  let onBoxChangeCallback = null;
  let onBoxCommitCallback = null;
  let fitRafId = null;

  function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }

  function sanitizeBox(raw) {
    const input = raw && typeof raw === 'object' ? raw : {};
    const widthPct = Number(
      clamp(
        typeof input.widthPct === 'number' && Number.isFinite(input.widthPct)
          ? input.widthPct
          : DEFAULT_BOX.widthPct,
        0.15,
        1
      ).toFixed(4)
    );
    const heightPct = Number(
      clamp(
        typeof input.heightPct === 'number' && Number.isFinite(input.heightPct)
          ? input.heightPct
          : DEFAULT_BOX.heightPct,
        0.08,
        1
      ).toFixed(4)
    );
    const leftPct = Number(
      clamp(
        typeof input.leftPct === 'number' && Number.isFinite(input.leftPct)
          ? input.leftPct
          : DEFAULT_BOX.leftPct,
        0,
        Math.max(0, 1 - widthPct)
      ).toFixed(4)
    );
    const topPct = Number(
      clamp(
        typeof input.topPct === 'number' && Number.isFinite(input.topPct)
          ? input.topPct
          : DEFAULT_BOX.topPct,
        0,
        Math.max(0, 1 - heightPct)
      ).toFixed(4)
    );

    return { leftPct, topPct, widthPct, heightPct };
  }

  /**
   * Pure geometry calculation when dragging any border/corner edge.
   * Strictly clamps box within [0, playerWidth] x [0, playerHeight].
   */
  function computeResizedBox(startBox, edge, deltaX, deltaY, playerWidth, playerHeight) {
    const safe = sanitizeBox(startBox);
    if (
      typeof playerWidth !== 'number' ||
      typeof playerHeight !== 'number' ||
      !Number.isFinite(playerWidth) ||
      !Number.isFinite(playerHeight) ||
      playerWidth <= 0 ||
      playerHeight <= 0
    ) {
      return safe;
    }

    const minW = Math.min(BOX_LIMITS.MIN_WIDTH_PX, playerWidth);
    const minH = Math.min(BOX_LIMITS.MIN_HEIGHT_PX, playerHeight);

    let left = safe.leftPct * playerWidth;
    let top = safe.topPct * playerHeight;
    let right = left + safe.widthPct * playerWidth;
    let bottom = top + safe.heightPct * playerHeight;

    if (edge.includes('w')) {
      left = clamp(left + deltaX, 0, right - minW);
    }
    if (edge.includes('e')) {
      right = clamp(right + deltaX, left + minW, playerWidth);
    }
    if (edge.includes('n')) {
      top = clamp(top + deltaY, 0, bottom - minH);
    }
    if (edge.includes('s')) {
      bottom = clamp(bottom + deltaY, top + minH, playerHeight);
    }

    return {
      leftPct: Number((left / playerWidth).toFixed(4)),
      topPct: Number((top / playerHeight).toFixed(4)),
      widthPct: Number(((right - left) / playerWidth).toFixed(4)),
      heightPct: Number(((bottom - top) / playerHeight).toFixed(4))
    };
  }

  /**
   * Binary-search the largest integer font size in [minPx, maxPx] where fitsFn(size) is true.
   */
  function binarySearchFontSize(minPx, maxPx, fitsFn) {
    let low = Math.max(1, Math.floor(minPx));
    let high = Math.max(low, Math.floor(maxPx));
    let best = low;

    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      if (fitsFn(mid)) {
        best = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    return best;
  }

  function applyBoxCssVars(doc, box) {
    if (!doc || !doc.documentElement) return;
    const safe = sanitizeBox(box);
    const rootEl = doc.documentElement;
    rootEl.style.setProperty('--mt-box-left', `${(safe.leftPct * 100).toFixed(2)}%`);
    rootEl.style.setProperty('--mt-box-top', `${(safe.topPct * 100).toFixed(2)}%`);
    rootEl.style.setProperty('--mt-box-width', `${(safe.widthPct * 100).toFixed(2)}%`);
    rootEl.style.setProperty('--mt-box-height', `${(safe.heightPct * 100).toFixed(2)}%`);
  }

  function clearBoxCssVars(doc) {
    if (!doc || !doc.documentElement) return;
    const rootEl = doc.documentElement;
    rootEl.style.removeProperty('--mt-box-left');
    rootEl.style.removeProperty('--mt-box-top');
    rootEl.style.removeProperty('--mt-box-width');
    rootEl.style.removeProperty('--mt-box-height');
    rootEl.style.removeProperty('--mt-box-auto-font-size');
  }

  /**
   * Dynamically scale caption text so it auto-fills 100% of the caption box
   * without overflowing either width or height.
   */
  function fitCaptionsInBox(doc, player) {
    if (!doc || !doc.documentElement || !player) return null;
    const selectors = ns.selectors || {
      CAPTION_WINDOW: '.caption-window',
      CAPTION_SEGMENT: '.ytp-caption-segment'
    };

    const captionWin = player.querySelector(selectors.CAPTION_WINDOW);
    if (!captionWin) return null;

    const segments = captionWin.querySelectorAll(selectors.CAPTION_SEGMENT);
    if (!segments || segments.length === 0) return null;

    const boxRect = captionWin.getBoundingClientRect();
    const availW = Math.max(24, boxRect.width - BOX_LIMITS.BOX_PADDING_X_PX);
    const availH = Math.max(18, boxRect.height - BOX_LIMITS.BOX_PADDING_Y_PX);

    const captionsText =
      captionWin.querySelector('.captions-text') || captionWin.firstElementChild;
    if (!captionsText) return null;

    const maxCandidate = Math.min(
      BOX_LIMITS.MAX_AUTO_FONT_PX,
      Math.max(BOX_LIMITS.MIN_AUTO_FONT_PX, Math.floor(availH))
    );

    const rootEl = doc.documentElement;
    const bestPx = binarySearchFontSize(
      BOX_LIMITS.MIN_AUTO_FONT_PX,
      maxCandidate,
      (testPx) => {
        rootEl.style.setProperty('--mt-box-auto-font-size', `${testPx}px`);
        const rect = captionsText.getBoundingClientRect();
        return rect.height <= availH + 1 && rect.width <= availW + 1;
      }
    );

    rootEl.style.setProperty('--mt-box-auto-font-size', `${bestPx}px`);
    return bestPx;
  }

  function scheduleFit(doc, player) {
    if (typeof root.requestAnimationFrame !== 'function') {
      fitCaptionsInBox(doc, player);
      return;
    }
    if (fitRafId !== null) return;
    fitRafId = root.requestAnimationFrame(() => {
      fitRafId = null;
      fitCaptionsInBox(doc, player);
    });
  }

  function buildOverlayCss() {
    return [
      ':host {',
      '  position: absolute;',
      '  inset: 0;',
      '  pointer-events: none;',
      '  z-index: 55;',
      '}',
      '.frame {',
      '  position: absolute;',
      '  box-sizing: border-box;',
      '  border-radius: 12px;',
      '  border: 1.5px dashed rgba(255, 255, 255, 0.35);',
      '  pointer-events: none;',
      '  transition: border-color 0.12s ease;',
      '}',
      '.frame.is-hovered, .frame.is-dragging {',
      '  border: 2px solid #FFFFFF;',
      '  box-shadow: 0 0 0 1px #000000;',
      '}',
      '.edge {',
      '  position: absolute;',
      '  pointer-events: auto;',
      '  background: transparent;',
      '  touch-action: none;',
      '}',
      '.edge-n { top: -5px; left: 10px; right: 10px; height: 10px; cursor: ns-resize; }',
      '.edge-s { bottom: -5px; left: 10px; right: 10px; height: 10px; cursor: ns-resize; }',
      '.edge-w { left: -5px; top: 10px; bottom: 10px; width: 10px; cursor: ew-resize; }',
      '.edge-e { right: -5px; top: 10px; bottom: 10px; width: 10px; cursor: ew-resize; }',
      '.edge-nw { top: -6px; left: -6px; width: 14px; height: 14px; cursor: nwse-resize; }',
      '.edge-ne { top: -6px; right: -6px; width: 14px; height: 14px; cursor: nesw-resize; }',
      '.edge-sw { bottom: -6px; left: -6px; width: 14px; height: 14px; cursor: nesw-resize; }',
      '.edge-se { bottom: -6px; right: -6px; width: 14px; height: 14px; cursor: nwse-resize; }'
    ].join('\n');
  }

  function unmountOverlay(doc) {
    if (overlayHost && typeof overlayHost.remove === 'function') {
      overlayHost.remove();
    } else if (doc && typeof doc.getElementById === 'function') {
      const existing = doc.getElementById(OVERLAY_ID);
      if (existing && typeof existing.remove === 'function') {
        existing.remove();
      }
    }
    overlayHost = null;
    overlayFrame = null;
    activeDrag = null;
  }

  function positionOverlayFrame(box) {
    if (!overlayFrame) return;
    const safe = sanitizeBox(box);
    overlayFrame.style.left = `${(safe.leftPct * 100).toFixed(2)}%`;
    overlayFrame.style.top = `${(safe.topPct * 100).toFixed(2)}%`;
    overlayFrame.style.width = `${(safe.widthPct * 100).toFixed(2)}%`;
    overlayFrame.style.height = `${(safe.heightPct * 100).toFixed(2)}%`;
  }

  function createOverlay(doc, player) {
    const host = doc.createElement('div');
    host.id = OVERLAY_ID;

    const shadow = host.attachShadow({ mode: 'closed' });
    const style = doc.createElement('style');
    style.textContent = buildOverlayCss();

    const frame = doc.createElement('div');
    frame.className = 'frame';

    for (const edgeName of Object.keys(EDGE_CURSORS)) {
      const handle = doc.createElement('div');
      handle.className = `edge edge-${edgeName}`;
      handle.dataset.edge = edgeName;

      handle.addEventListener('pointerenter', () => {
        frame.classList.add('is-hovered');
      });
      handle.addEventListener('pointerleave', () => {
        if (!activeDrag) {
          frame.classList.remove('is-hovered');
        }
      });

      const blockClick = (e) => {
        if (typeof e.stopPropagation === 'function') e.stopPropagation();
        if (typeof e.preventDefault === 'function') e.preventDefault();
      };
      handle.addEventListener('click', blockClick);
      handle.addEventListener('dblclick', blockClick);

      handle.addEventListener('pointerdown', (e) => {
        blockClick(e);
        const rect = player.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;

        activeDrag = {
          edge: edgeName,
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          startBox: { ...latestBox },
          playerWidth: rect.width,
          playerHeight: rect.height
        };
        frame.classList.add('is-dragging');
        if (typeof handle.setPointerCapture === 'function') {
          try {
            handle.setPointerCapture(e.pointerId);
          } catch {
            // Ignore capture errors in synthetic tests
          }
        }
      });

      handle.addEventListener('pointermove', (e) => {
        if (!activeDrag || activeDrag.pointerId !== e.pointerId) return;
        blockClick(e);
        const nextBox = computeResizedBox(
          activeDrag.startBox,
          activeDrag.edge,
          e.clientX - activeDrag.startX,
          e.clientY - activeDrag.startY,
          activeDrag.playerWidth,
          activeDrag.playerHeight
        );
        latestBox = nextBox;
        applyBoxCssVars(doc, nextBox);
        positionOverlayFrame(nextBox);
        scheduleFit(doc, player);
        if (typeof onBoxChangeCallback === 'function') {
          onBoxChangeCallback(nextBox);
        }
      });

      const endDrag = (e) => {
        if (!activeDrag || activeDrag.pointerId !== e.pointerId) return;
        blockClick(e);
        activeDrag = null;
        frame.classList.remove('is-dragging');
        frame.classList.remove('is-hovered');
        if (typeof onBoxCommitCallback === 'function') {
          onBoxCommitCallback({ ...latestBox });
        }
      };

      handle.addEventListener('pointerup', endDrag);
      handle.addEventListener('pointercancel', endDrag);

      frame.appendChild(handle);
    }

    shadow.appendChild(style);
    shadow.appendChild(frame);

    return { host, frame };
  }

  function syncResizableBox(doc, player, settings, callbacks) {
    const safe = settings && typeof settings === 'object' ? settings : {};
    const enabled = safe.enabled !== false;
    const boxActive = enabled && safe.roundedBackgroundEnabled !== false;

    if (!doc || !player || !boxActive) {
      unmountOverlay(doc);
      clearBoxCssVars(doc);
      return { active: false };
    }

    const selectors = ns.selectors || { CAPTION_WINDOW: '.caption-window' };
    const captionWin =
      typeof player.querySelector === 'function'
        ? player.querySelector(selectors.CAPTION_WINDOW)
        : null;

    if (!activeDrag) {
      latestBox = sanitizeBox(safe.captionBox);
    }

    applyBoxCssVars(doc, latestBox);
    onBoxChangeCallback = callbacks?.onChange || null;
    onBoxCommitCallback = callbacks?.onCommit || null;

    if (!captionWin) {
      // Hide resize handles cleanly when no captions are currently displayed
      unmountOverlay(doc);
      return { active: true, overlayVisible: false, box: latestBox };
    }

    if (!overlayHost || overlayHost.parentNode !== player) {
      unmountOverlay(doc);
      const created = createOverlay(doc, player);
      overlayHost = created.host;
      overlayFrame = created.frame;
      player.appendChild(overlayHost);
    }

    positionOverlayFrame(latestBox);
    scheduleFit(doc, player);

    return { active: true, overlayVisible: true, box: latestBox };
  }

  ns.resizableBox = Object.freeze({
    OVERLAY_ID,
    DEFAULT_BOX,
    BOX_LIMITS,
    EDGE_CURSORS,
    sanitizeBox,
    computeResizedBox,
    binarySearchFontSize,
    fitCaptionsInBox,
    syncResizableBox,
    unmountOverlay
  });
})(globalThis);
