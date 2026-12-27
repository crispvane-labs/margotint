/**
 * MargoTint — Optional On-Player Quick-Control Strip (Slice 5)
 * Isolated inside a closed Shadow DOM mounted in .html5-video-player.
 * Monochrome high-contrast WCAG 2.2 AA styling, click/hotkey isolation,
 * and automatic clean removal when disabled or on narrow miniplayers.
 */
(function (root) {
  'use strict';

  const ns = (root.__MARGOTINT__ = root.__MARGOTINT__ || {});
  const HOST_ID = 'margotint-quick-pill-host';
  const MIN_PLAYER_WIDTH_PX = 320;

  let currentHost = null;
  let refs = null;
  let activeActionHandler = null;

  function resolveTheme(themeMode) {
    if (themeMode === 'light' || themeMode === 'dark') {
      return themeMode;
    }
    if (
      typeof root.matchMedia === 'function' &&
      root.matchMedia('(prefers-color-scheme: dark)').matches
    ) {
      return 'dark';
    }
    return 'light';
  }

  function buildShadowCss() {
    return [
      ':host {',
      '  position: absolute;',
      '  top: 12px;',
      '  right: 12px;',
      '  z-index: 60;',
      '  pointer-events: auto;',
      '}',
      '.pill {',
      '  display: inline-flex;',
      '  align-items: center;',
      '  gap: 6px;',
      '  padding: 5px 8px;',
      '  border-radius: 10px;',
      '  border: 2px solid var(--border);',
      '  background-color: var(--bg);',
      '  color: var(--fg);',
      '  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;',
      '  font-size: 12px;',
      '  opacity: 0.28;',
      '  transition: opacity 0.15s ease;',
      '}',
      '.pill:hover, .pill:focus-within {',
      '  opacity: 1;',
      '}',
      '.pill[data-theme="light"] {',
      '  --bg: #FFFFFF;',
      '  --fg: #000000;',
      '  --border: #000000;',
      '  --btn-bg: #000000;',
      '  --btn-fg: #FFFFFF;',
      '  --btn-active-bg: #FFFFFF;',
      '  --btn-active-fg: #000000;',
      '}',
      '.pill[data-theme="dark"] {',
      '  --bg: #000000;',
      '  --fg: #FFFFFF;',
      '  --border: #FFFFFF;',
      '  --btn-bg: #FFFFFF;',
      '  --btn-fg: #000000;',
      '  --btn-active-bg: #000000;',
      '  --btn-active-fg: #FFFFFF;',
      '}',
      '.btn {',
      '  min-height: 26px;',
      '  min-width: 28px;',
      '  padding: 3px 8px;',
      '  border-radius: 7px;',
      '  border: 2px solid var(--btn-bg);',
      '  background-color: var(--btn-bg);',
      '  color: var(--btn-fg);',
      '  font-family: inherit;',
      '  font-size: 11px;',
      '  font-weight: 700;',
      '  cursor: pointer;',
      '}',
      '.btn.is-active {',
      '  background-color: var(--btn-active-bg);',
      '  color: var(--btn-active-fg);',
      '  border-color: var(--border);',
      '}',
      '.btn:disabled {',
      '  opacity: 0.4;',
      '  cursor: not-allowed;',
      '}',
      '.btn:focus-visible {',
      '  outline: 2px solid var(--fg);',
      '  outline-offset: 2px;',
      '}',
      '.size-readout {',
      '  min-width: 34px;',
      '  text-align: center;',
      '  font-weight: 700;',
      '  font-variant-numeric: tabular-nums;',
      '  color: var(--fg);',
      '}'
    ].join('\n');
  }

  function unmountQuickPill(doc) {
    if (currentHost && typeof currentHost.remove === 'function') {
      currentHost.remove();
    } else if (doc && typeof doc.getElementById === 'function') {
      const existing = doc.getElementById(HOST_ID);
      if (existing && typeof existing.remove === 'function') {
        existing.remove();
      }
    }
    currentHost = null;
    refs = null;
    activeActionHandler = null;
  }

  function createPillHost(doc) {
    const host = doc.createElement('div');
    host.id = HOST_ID;

    const shadow = host.attachShadow({ mode: 'closed' });
    const style = doc.createElement('style');
    style.textContent = buildShadowCss();

    const pill = doc.createElement('div');
    pill.className = 'pill';
    pill.setAttribute('role', 'toolbar');
    pill.setAttribute('aria-label', 'MargoTint quick caption controls');

    // Isolate pointer & keyboard events so YouTube never pauses or hijacks hotkeys
    const stopEvent = (e) => {
      if (typeof e.stopPropagation === 'function') {
        e.stopPropagation();
      }
    };
    for (const evtName of ['click', 'mousedown', 'pointerdown', 'dblclick', 'keydown', 'keyup']) {
      pill.addEventListener(evtName, stopEvent);
    }

    const btnSmaller = doc.createElement('button');
    btnSmaller.type = 'button';
    btnSmaller.className = 'btn';
    btnSmaller.textContent = 'A−';
    btnSmaller.setAttribute('aria-label', 'Decrease caption font size');
    btnSmaller.addEventListener('click', (e) => {
      stopEvent(e);
      if (typeof activeActionHandler === 'function') {
        activeActionHandler('font-decrease');
      }
    });

    const readout = doc.createElement('span');
    readout.className = 'size-readout';
    readout.textContent = 'Auto';

    const btnLarger = doc.createElement('button');
    btnLarger.type = 'button';
    btnLarger.className = 'btn';
    btnLarger.textContent = 'A+';
    btnLarger.setAttribute('aria-label', 'Increase caption font size');
    btnLarger.addEventListener('click', (e) => {
      stopEvent(e);
      if (typeof activeActionHandler === 'function') {
        activeActionHandler('font-increase');
      }
    });

    const btnBg = doc.createElement('button');
    btnBg.type = 'button';
    btnBg.className = 'btn';
    btnBg.textContent = 'BG';
    btnBg.setAttribute('aria-label', 'Toggle rounded caption background');
    btnBg.addEventListener('click', (e) => {
      stopEvent(e);
      if (typeof activeActionHandler === 'function') {
        activeActionHandler('toggle-bg');
      }
    });

    pill.appendChild(btnSmaller);
    pill.appendChild(readout);
    pill.appendChild(btnLarger);
    pill.appendChild(btnBg);

    shadow.appendChild(style);
    shadow.appendChild(pill);

    return {
      host,
      refs: { pill, btnSmaller, readout, btnLarger, btnBg }
    };
  }

  function syncQuickPill(doc, player, settings, boundsInfo, onAction) {
    const safe = settings && typeof settings === 'object' ? settings : {};
    const enabled = safe.enabled !== false;
    const showQuick = safe.showOnPlayerQuickControls !== false;
    const playerWidth = boundsInfo?.playerWidth ?? 0;

    if (!doc || !player || !enabled || !showQuick || (playerWidth > 0 && playerWidth < MIN_PLAYER_WIDTH_PX)) {
      unmountQuickPill(doc);
      return { mounted: false };
    }

    if (!currentHost || currentHost.parentNode !== player) {
      unmountQuickPill(doc);
      const created = createPillHost(doc);
      currentHost = created.host;
      refs = created.refs;
      player.appendChild(currentHost);
    }

    activeActionHandler = onAction;

    const theme = resolveTheme(safe.themeMode);
    refs.pill.setAttribute('data-theme', theme);

    const effectivePx = boundsInfo?.effectiveFontSizePx ?? null;
    refs.readout.textContent = effectivePx !== null ? `${effectivePx}px` : 'Auto';
    refs.btnSmaller.disabled = Boolean(boundsInfo?.atMinFontSize);
    refs.btnLarger.disabled = Boolean(boundsInfo?.atMaxFontSize);

    const bgOn = safe.roundedBackgroundEnabled !== false;
    refs.btnBg.classList.toggle('is-active', bgOn);
    refs.btnBg.setAttribute('aria-pressed', String(bgOn));
    refs.btnBg.textContent = bgOn ? '✓ BG' : 'BG';

    return {
      mounted: true,
      theme,
      bgOn,
      readout: refs.readout.textContent
    };
  }

  ns.quickPill = Object.freeze({
    HOST_ID,
    MIN_PLAYER_WIDTH_PX,
    syncQuickPill,
    unmountQuickPill
  });
})(globalThis);
