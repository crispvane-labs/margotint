/**
 * MargoTint — Caption Styler (Slice 2: Font Outline Thickness & Outline Colour)
 * Applies strictly sanitized CSS custom properties and scoped rules to YouTube captions.
 * Zero innerHTML, zero page-script globals, instant clean restore when disabled.
 */
(function (root) {
  'use strict';

  const ns = (root.__MARGOTINT__ = root.__MARGOTINT__ || {});
  const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

  const LIMITS = Object.freeze({
    MIN_OUTLINE_THICKNESS_PX: 0,
    MAX_OUTLINE_THICKNESS_PX: 6,
    OUTLINE_THICKNESS_STEP_PX: 0.5
  });

  function sanitizeOutlineThickness(value) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return 1.5;
    }
    const clamped = Math.min(
      LIMITS.MAX_OUTLINE_THICKNESS_PX,
      Math.max(LIMITS.MIN_OUTLINE_THICKNESS_PX, value)
    );
    return Number(
      (Math.round(clamped / LIMITS.OUTLINE_THICKNESS_STEP_PX) *
        LIMITS.OUTLINE_THICKNESS_STEP_PX).toFixed(1)
    );
  }

  function sanitizeOutlineColor(value) {
    if (typeof value !== 'string') {
      return '#000000';
    }
    const trimmed = value.trim();
    return HEX_COLOR_RE.test(trimmed) ? trimmed.toUpperCase() : '#000000';
  }

  function buildScopedCss(selectors) {
    const seg = selectors.CAPTION_SEGMENT;
    const win = selectors.CAPTION_WINDOW || '.caption-window';
    return [
      `html[data-margotint-enabled="true"][data-margotint-outline="true"] ${seg} {`,
      '  -webkit-text-stroke-width: var(--mt-outline-width, 1.5px) !important;',
      '  -webkit-text-stroke-color: var(--mt-outline-color, #000000) !important;',
      '  paint-order: stroke fill !important;',
      '  text-shadow: none !important;',
      '}',
      `html[data-margotint-enabled="true"][data-margotint-outline="false"] ${seg} {`,
      '  -webkit-text-stroke-width: 0px !important;',
      '  text-shadow: none !important;',
      '}',
      `html[data-margotint-enabled="true"][data-margotint-bg="on"] ${win} {`,
      '  position: absolute !important;',
      '  left: var(--mt-box-left, 15%) !important;',
      '  top: var(--mt-box-top, 72%) !important;',
      '  width: var(--mt-box-width, 70%) !important;',
      '  height: var(--mt-box-height, 22%) !important;',
      '  right: auto !important;',
      '  bottom: auto !important;',
      '  margin: 0 !important;',
      '  transform: none !important;',
      '  max-width: 100% !important;',
      '  max-height: 100% !important;',
      '  box-sizing: border-box !important;',
      '  background: rgba(0, 0, 0, 0.78) !important;',
      '  background-color: rgba(0, 0, 0, 0.78) !important;',
      '  border-radius: 12px !important;',
      '  padding: 7px 12px !important;',
      '  display: flex !important;',
      '  flex-direction: column !important;',
      '  align-items: center !important;',
      '  justify-content: center !important;',
      '  overflow: hidden !important;',
      '  text-align: center !important;',
      '}',
      `html[data-margotint-enabled="true"][data-margotint-bg="on"] ${win} .captions-text {`,
      '  display: block !important;',
      '  width: 100% !important;',
      '  text-align: center !important;',
      '}',
      `html[data-margotint-enabled="true"][data-margotint-bg="on"] ${seg} {`,
      '  background: transparent !important;',
      '  background-color: transparent !important;',
      '  border-radius: 0 !important;',
      '  padding: 0 !important;',
      '  font-size: var(--mt-box-auto-font-size, var(--mt-font-size, 24px)) !important;',
      '  line-height: 1.2 !important;',
      '  overflow-wrap: break-word !important;',
      '}',
      `html[data-margotint-enabled="true"][data-margotint-bg="off"] ${win},`,
      `html[data-margotint-enabled="true"][data-margotint-bg="off"] ${seg} {`,
      '  background: transparent !important;',
      '  background-color: transparent !important;',
      '  border-radius: 0 !important;',
      '  padding: 0 !important;',
      '}',
      `html[data-margotint-enabled="true"][data-margotint-fontsize="custom"] ${seg} {`,
      '  font-size: var(--mt-font-size) !important;',
      '  max-width: 100% !important;',
      '  overflow-wrap: break-word !important;',
      '}',
      `html[data-margotint-enabled="true"][data-margotint-fontsize="custom"] ${win} {`,
      '  max-width: calc(100% - 24px) !important;',
      '  max-height: calc(100% - 24px) !important;',
      '  overflow: hidden !important;',
      '}'
    ].join('\n');
  }

  function ensureStyleElement(doc) {
    const selectors = ns.selectors || {
      STYLE_ELEMENT_ID: 'margotint-caption-styles',
      CAPTION_SEGMENT: '.ytp-caption-segment'
    };
    let styleEl = doc.getElementById(selectors.STYLE_ELEMENT_ID);
    if (!styleEl) {
      styleEl = doc.createElement('style');
      styleEl.id = selectors.STYLE_ELEMENT_ID;
      styleEl.textContent = buildScopedCss(selectors);
      const target = doc.head || doc.documentElement;
      if (target) {
        target.appendChild(styleEl);
      }
    }
    return styleEl;
  }

  function applyCaptionSettings(doc, settings, options) {
    if (!doc || !doc.documentElement) {
      return { applied: false };
    }

    const rootEl = doc.documentElement;
    const safe = settings && typeof settings === 'object' ? settings : {};
    const opts = options && typeof options === 'object' ? options : {};
    const enabled = safe.enabled !== false;

    ensureStyleElement(doc);

    if (!enabled) {
      rootEl.setAttribute('data-margotint-enabled', 'false');
      rootEl.removeAttribute('data-margotint-outline');
      rootEl.removeAttribute('data-margotint-bg');
      rootEl.removeAttribute('data-margotint-fontsize');
      rootEl.style.removeProperty('--mt-outline-width');
      rootEl.style.removeProperty('--mt-outline-color');
      rootEl.style.removeProperty('--mt-font-size');
      return { applied: true, enabled: false };
    }

    const outlineThicknessPx = sanitizeOutlineThickness(safe.outlineThicknessPx);
    const outlineColor = sanitizeOutlineColor(safe.outlineColor);
    const roundedBackgroundEnabled =
      typeof safe.roundedBackgroundEnabled === 'boolean'
        ? safe.roundedBackgroundEnabled
        : true;

    const boundsApi = ns.captionBounds;
    const clampedFont = boundsApi
      ? boundsApi.clampFontSizePx(safe.fontSizePx, opts.maxFontSizePx)
      : { effectivePx: null, minPx: 14, maxPx: 48, atMin: false, atMax: false };

    rootEl.setAttribute('data-margotint-enabled', 'true');
    rootEl.setAttribute(
      'data-margotint-outline',
      outlineThicknessPx > 0 ? 'true' : 'false'
    );
    rootEl.setAttribute(
      'data-margotint-bg',
      roundedBackgroundEnabled ? 'on' : 'off'
    );
    rootEl.style.setProperty('--mt-outline-width', `${outlineThicknessPx}px`);
    rootEl.style.setProperty('--mt-outline-color', outlineColor);

    if (clampedFont.effectivePx !== null) {
      rootEl.setAttribute('data-margotint-fontsize', 'custom');
      rootEl.style.setProperty('--mt-font-size', `${clampedFont.effectivePx}px`);
    } else {
      rootEl.removeAttribute('data-margotint-fontsize');
      rootEl.style.removeProperty('--mt-font-size');
    }

    return {
      applied: true,
      enabled: true,
      outlineThicknessPx,
      outlineColor,
      roundedBackgroundEnabled,
      effectiveFontSizePx: clampedFont.effectivePx,
      minFontSizePx: clampedFont.minPx,
      maxFontSizePx: clampedFont.maxPx,
      atMinFontSize: clampedFont.atMin,
      atMaxFontSize: clampedFont.atMax
    };
  }

  ns.captionStyler = Object.freeze({
    sanitizeOutlineThickness,
    sanitizeOutlineColor,
    buildScopedCss,
    ensureStyleElement,
    applyCaptionSettings
  });
})(globalThis);
