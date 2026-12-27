import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = path.resolve(import.meta.dirname, '..');

function loadContentStyler() {
  const sandbox = { globalThis: {} };
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);

  for (const rel of [
    'src/content/selectors.js',
    'src/content/captionBounds.js',
    'src/content/captionStyler.js'
  ]) {
    const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    vm.runInContext(code, ctx, { filename: rel });
  }
  return sandbox.__MARGOTINT__;
}

function createFakeDocument() {
  const attrs = new Map();
  const styles = new Map();
  const elementsById = new Map();

  const head = {
    children: [],
    appendChild(el) {
      this.children.push(el);
      if (el.id) elementsById.set(el.id, el);
    }
  };

  const documentElement = {
    setAttribute(k, v) {
      attrs.set(k, String(v));
    },
    getAttribute(k) {
      return attrs.get(k) ?? null;
    },
    removeAttribute(k) {
      attrs.delete(k);
    },
    style: {
      setProperty(k, v) {
        styles.set(k, String(v));
      },
      getPropertyValue(k) {
        return styles.get(k) ?? '';
      },
      removeProperty(k) {
        styles.delete(k);
      }
    }
  };

  return {
    head,
    documentElement,
    getElementById(id) {
      return elementsById.get(id) ?? null;
    },
    createElement(tag) {
      return { tagName: tag.toUpperCase(), id: '', textContent: '' };
    }
  };
}

test('captionStyler injects scoped style element once and sets sanitized CSS custom properties', () => {
  const { selectors, captionStyler } = loadContentStyler();
  const doc = createFakeDocument();

  const res = captionStyler.applyCaptionSettings(doc, {
    enabled: true,
    outlineThicknessPx: 3.0,
    outlineColor: '#ffd600'
  });

  assert.equal(res.applied, true);
  assert.equal(res.outlineThicknessPx, 3);
  assert.equal(res.outlineColor, '#FFD600');
  assert.equal(doc.documentElement.getAttribute('data-margotint-enabled'), 'true');
  assert.equal(doc.documentElement.getAttribute('data-margotint-outline'), 'true');
  assert.equal(doc.documentElement.style.getPropertyValue('--mt-outline-width'), '3px');
  assert.equal(doc.documentElement.style.getPropertyValue('--mt-outline-color'), '#FFD600');

  const styleEl = doc.getElementById(selectors.STYLE_ELEMENT_ID);
  assert.ok(styleEl);
  assert.match(styleEl.textContent, /-webkit-text-stroke-width/);
  assert.match(styleEl.textContent, /paint-order:\s*stroke fill/);

  // Re-applying does not duplicate style tag
  captionStyler.applyCaptionSettings(doc, { enabled: true, outlineThicknessPx: 0 });
  assert.equal(doc.head.children.length, 1);
  assert.equal(doc.documentElement.getAttribute('data-margotint-outline'), 'false');
});

test('captionStyler rejects malicious CSS injection strings and cleans up when disabled', () => {
  const { captionStyler } = loadContentStyler();
  const doc = createFakeDocument();

  const res = captionStyler.applyCaptionSettings(doc, {
    enabled: true,
    outlineThicknessPx: 999,
    outlineColor: 'red; } body { display: none'
  });

  assert.equal(res.outlineThicknessPx, 6);
  assert.equal(res.outlineColor, '#000000');

  captionStyler.applyCaptionSettings(doc, { enabled: false });
  assert.equal(doc.documentElement.getAttribute('data-margotint-enabled'), 'false');
  assert.equal(doc.documentElement.getAttribute('data-margotint-outline'), null);
  assert.equal(doc.documentElement.getAttribute('data-margotint-bg'), null);
  assert.equal(doc.documentElement.style.getPropertyValue('--mt-outline-width'), '');
  assert.equal(doc.documentElement.style.getPropertyValue('--mt-outline-color'), '');
});

test('captionStyler toggles rounded-corner background rectangle on and off cleanly', () => {
  const { selectors, captionStyler } = loadContentStyler();
  const doc = createFakeDocument();

  const onRes = captionStyler.applyCaptionSettings(doc, {
    enabled: true,
    roundedBackgroundEnabled: true
  });
  assert.equal(onRes.roundedBackgroundEnabled, true);
  assert.equal(doc.documentElement.getAttribute('data-margotint-bg'), 'on');

  const styleEl = doc.getElementById(selectors.STYLE_ELEMENT_ID);
  assert.match(styleEl.textContent, /border-radius:\s*10px\s*!important/);
  assert.match(styleEl.textContent, /data-margotint-bg="off"/);

  const offRes = captionStyler.applyCaptionSettings(doc, {
    enabled: true,
    roundedBackgroundEnabled: false
  });
  assert.equal(offRes.roundedBackgroundEnabled, false);
  assert.equal(doc.documentElement.getAttribute('data-margotint-bg'), 'off');
});

test('captionStyler clamps custom font size to frame max and readability floor and resets on null', () => {
  const { captionStyler } = loadContentStyler();
  const doc = createFakeDocument();

  const maxed = captionStyler.applyCaptionSettings(
    doc,
    { enabled: true, fontSizePx: 100 },
    { maxFontSizePx: 44 }
  );
  assert.equal(maxed.effectiveFontSizePx, 44);
  assert.equal(maxed.atMaxFontSize, true);
  assert.equal(doc.documentElement.getAttribute('data-margotint-fontsize'), 'custom');
  assert.equal(doc.documentElement.style.getPropertyValue('--mt-font-size'), '44px');

  const floored = captionStyler.applyCaptionSettings(
    doc,
    { enabled: true, fontSizePx: 6 },
    { maxFontSizePx: 44 }
  );
  assert.equal(floored.effectiveFontSizePx, 14);
  assert.equal(floored.atMinFontSize, true);
  assert.equal(doc.documentElement.style.getPropertyValue('--mt-font-size'), '14px');

  const reset = captionStyler.applyCaptionSettings(
    doc,
    { enabled: true, fontSizePx: null },
    { maxFontSizePx: 44 }
  );
  assert.equal(reset.effectiveFontSizePx, null);
  assert.equal(doc.documentElement.getAttribute('data-margotint-fontsize'), null);
  assert.equal(doc.documentElement.style.getPropertyValue('--mt-font-size'), '');
});
