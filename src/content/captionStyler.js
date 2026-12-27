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
      '  background: transparent !important;',
      '  background-color: transparent !important;',
      '}',
      `html[data-margotint-enabled="true"][data-margotint-bg="on"] ${seg} {`,
      '  background: rgba(0, 0, 0, 0.78) !important;',
      '  background-color: rgba(0, 0, 0, 0.78) !important;',
      '  border-radius: 10px !important;',
      '  padding: 0.14em 0.45em !important;',
      '  line-height: 1.4 !important;',
      '  box-decoration-break: clone !important;',
      '  -webkit-box-decoration-break: clone !important;',
      '}',
      `html[data-margotint-enabled="true"][data-margotint-bg="off"] ${win},`,
      `html[data-margotint-enabled="true"][data-margotint-bg="off"] ${seg} {`,
      '  background: transparent !important;',
      '  background-color: transparent !important;',
      '  border-radius: 0 !important;',
      '  padding: 0 !important;',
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

  function applyCaptionSettings(doc, settings) {
    if (!doc || !doc.documentElement) {
      return { applied: false };
    }

    const rootEl = doc.documentElement;
    const safe = settings && typeof settings === 'object' ? settings : {};
    const enabled = safe.enabled !== false;

    ensureStyleElement(doc);

    if (!enabled) {
      rootEl.setAttribute('data-margotint-enabled', 'false');
      rootEl.removeAttribute('data-margotint-outline');
      rootEl.removeAttribute('data-margotint-bg');
      rootEl.style.removeProperty('--mt-outline-width');
      rootEl.style.removeProperty('--mt-outline-color');
      return { applied: true, enabled: false };
    }

    const outlineThicknessPx = sanitizeOutlineThickness(safe.outlineThicknessPx);
    const outlineColor = sanitizeOutlineColor(safe.outlineColor);
    const roundedBackgroundEnabled =
      typeof safe.roundedBackgroundEnabled === 'boolean'
        ? safe.roundedBackgroundEnabled
        : true;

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

    return {
      applied: true,
      enabled: true,
      outlineThicknessPx,
      outlineColor,
      roundedBackgroundEnabled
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
