import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = path.resolve(import.meta.dirname, '..');

function loadCaptionBounds() {
  const sandbox = { globalThis: {} };
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  const code = fs.readFileSync(path.join(ROOT, 'src/content/captionBounds.js'), 'utf8');
  vm.runInContext(code, ctx, { filename: 'src/content/captionBounds.js' });
  return sandbox.__MARGOTINT__.captionBounds;
}

test('computeMaxFontSizePx scales cleanly across Miniplayer, Shorts, Normal, Theater, and 4K Fullscreen', () => {
  const { computeMaxFontSizePx, BOUNDS } = loadCaptionBounds();

  // Tiny miniplayer (320x180)
  const mini = computeMaxFontSizePx(320, 180);
  assert.ok(mini >= BOUNDS.MIN_READABLE_FONT_SIZE_PX && mini <= 24);

  // Vertical Shorts player (360x640) — width-constrained
  const shorts = computeMaxFontSizePx(360, 640);
  assert.equal(shorts, 24);

  // Standard 16:9 desktop player (854x480)
  const normal = computeMaxFontSizePx(854, 480);
  assert.equal(normal, 56);

  // 1080p Fullscreen (1920x1080) — capped at ABSOLUTE_MAX_FONT_SIZE_PX (120)
  const fullHd = computeMaxFontSizePx(1920, 1080);
  assert.equal(fullHd, 120);

  // 4K Fullscreen (3840x2160) — still capped cleanly at 120
  const fourK = computeMaxFontSizePx(3840, 2160);
  assert.equal(fourK, 120);

  // Invalid dimensions fall back safely
  assert.equal(computeMaxFontSizePx(0, 0), BOUNDS.FALLBACK_MAX_FONT_SIZE_PX);
  assert.equal(computeMaxFontSizePx(NaN, -100), BOUNDS.FALLBACK_MAX_FONT_SIZE_PX);
});

test('clampFontSizePx enforces readability floor (14px) and dynamic frame max', () => {
  const { clampFontSizePx } = loadCaptionBounds();

  const def = clampFontSizePx(null, 56);
  assert.equal(def.effectivePx, null);
  assert.equal(def.atMin, false);
  assert.equal(def.atMax, false);

  const tooSmall = clampFontSizePx(6, 56);
  assert.equal(tooSmall.effectivePx, 14);
  assert.equal(tooSmall.atMin, true);
  assert.equal(tooSmall.atMax, false);

  const tooBig = clampFontSizePx(110, 42);
  assert.equal(tooBig.effectivePx, 42);
  assert.equal(tooBig.atMin, false);
  assert.equal(tooBig.atMax, true);
});

test('stepFontSizePx steps down immediately from a larger fullscreen value when frame shrinks', () => {
  const { stepFontSizePx } = loadCaptionBounds();

  // Stored 80px from fullscreen, now in a 42px-max normal player -> pressing Smaller steps to 38px immediately
  const down = stepFontSizePx(80, -1, 42);
  assert.equal(down.effectivePx, 38);

  // Stepping up from 40px in a 42px-max player clamps cleanly to 42px
  const up = stepFontSizePx(40, 1, 42);
  assert.equal(up.effectivePx, 42);
  assert.equal(up.atMax, true);
});
