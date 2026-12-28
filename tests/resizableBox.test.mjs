import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = path.resolve(import.meta.dirname, '..');

function loadResizableBox() {
  const sandbox = { globalThis: {} };
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  for (const rel of ['src/content/selectors.js', 'src/content/resizableBox.js']) {
    const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    vm.runInContext(code, ctx, { filename: rel });
  }
  return sandbox.__MARGOTINT__.resizableBox;
}

test('EDGE_CURSORS uses double-headed arrows on 4 borders and hand grab pointer on 4 corners', () => {
  const { EDGE_CURSORS, computeResizedBox, DEFAULT_BOX } = loadResizableBox();
  assert.equal(EDGE_CURSORS.n, 'ns-resize');
  assert.equal(EDGE_CURSORS.s, 'ns-resize');
  assert.equal(EDGE_CURSORS.e, 'ew-resize');
  assert.equal(EDGE_CURSORS.w, 'ew-resize');
  assert.equal(EDGE_CURSORS.nw, 'grab');
  assert.equal(EDGE_CURSORS.se, 'grab');
  assert.equal(EDGE_CURSORS.ne, 'grab');
  assert.equal(EDGE_CURSORS.sw, 'grab');

  // Dragging any corner repositions the box while preserving widthPct and heightPct
  const moved = computeResizedBox(DEFAULT_BOX, 'nw', 100, -100, 1000, 500);
  assert.equal(moved.widthPct, DEFAULT_BOX.widthPct);
  assert.equal(moved.heightPct, DEFAULT_BOX.heightPct);
  assert.equal(moved.leftPct, 0.25);
  assert.equal(moved.topPct, 0.52);

  // Dragging corner past video frame clamps strictly inside [0, 1 - size]
  const clamped = computeResizedBox(DEFAULT_BOX, 'se', 999, 999, 1000, 500);
  assert.equal(clamped.widthPct, DEFAULT_BOX.widthPct);
  assert.equal(clamped.heightPct, DEFAULT_BOX.heightPct);
  assert.equal(clamped.leftPct, 0.3);
  assert.equal(clamped.topPct, 0.78);
});

test('computeResizedBox strictly clamps dragged edges inside current YouTube video frame', () => {
  const { computeResizedBox, DEFAULT_BOX } = loadResizableBox();

  // Dragging West edge far past left boundary clamps leftPct to 0
  const dragLeftPastFrame = computeResizedBox(DEFAULT_BOX, 'w', -500, 0, 1000, 500);
  assert.equal(dragLeftPastFrame.leftPct, 0);
  assert.equal(dragLeftPastFrame.widthPct, 0.85);

  // Dragging East edge far past right boundary clamps leftPct + widthPct <= 1
  const dragRightPastFrame = computeResizedBox(DEFAULT_BOX, 'e', 800, 0, 1000, 500);
  assert.equal(dragRightPastFrame.leftPct, 0.15);
  assert.equal(dragRightPastFrame.widthPct, 0.85);

  // Dragging North edge far past top boundary clamps topPct to 0
  const dragTopPastFrame = computeResizedBox(DEFAULT_BOX, 'n', 0, -900, 1000, 500);
  assert.equal(dragTopPastFrame.topPct, 0);
  assert.equal(dragTopPastFrame.heightPct, 0.94);

  // Dragging South edge past bottom boundary clamps topPct + heightPct <= 1
  const dragBottomPastFrame = computeResizedBox(DEFAULT_BOX, 's', 0, 500, 1000, 500);
  assert.equal(dragBottomPastFrame.topPct, 0.72);
  assert.equal(dragBottomPastFrame.heightPct, 0.28);
});

test('computeResizedBox enforces minimum readable box dimensions when shrinking', () => {
  const { computeResizedBox, DEFAULT_BOX } = loadResizableBox();

  // Shrinking East edge way past West edge stops at MIN_WIDTH_PX (120 / 1000 = 0.12)
  const shrunkW = computeResizedBox(DEFAULT_BOX, 'e', -900, 0, 1000, 500);
  assert.equal(shrunkW.widthPct, 0.12);

  // Shrinking South edge way past North edge stops at MIN_HEIGHT_PX (44 / 500 = 0.088)
  const shrunkH = computeResizedBox(DEFAULT_BOX, 's', 0, -400, 1000, 500);
  assert.equal(shrunkH.heightPct, 0.088);
});

test('computeBoxMaxFontSizePx derives steady max font size strictly from box pixel dimensions', () => {
  const { computeBoxMaxFontSizePx } = loadResizableBox();

  // Normal box (600x110) with 28x16 padding -> steady 42px
  assert.equal(computeBoxMaxFontSizePx(600, 110), 42);

  // Larger box (800x260) -> larger steady font size (64px)
  assert.equal(computeBoxMaxFontSizePx(800, 260), 64);

  // Tiny box enforces 14px readability floor
  assert.equal(computeBoxMaxFontSizePx(140, 44), 14);

  // Invalid dimensions fall back safely to 36px
  assert.equal(computeBoxMaxFontSizePx(0, 0), 36);
});

test('extractNewWords isolates newly spoken words across rolling YouTube captions', () => {
  const { extractNewWords } = loadResizableBox();

  assert.deepEqual([...extractNewWords('', 'So this is my')], ['So', 'this', 'is', 'my']);
  assert.deepEqual([...extractNewWords('So this is my', 'So this is my home lab')], ['home', 'lab']);
  assert.deepEqual(
    [...extractNewWords('So this is my home lab', 'home lab server setup')],
    ['server', 'setup']
  );
  assert.deepEqual([...extractNewWords('same text', 'same text')], []);
  assert.deepEqual([...extractNewWords('old sentence', 'brand new cue')], ['brand', 'new', 'cue']);
});

test('appendWordsWithPageTurn deletes all text and restarts at top-left when box overflows', () => {
  const { appendWordsWithPageTurn } = loadResizableBox();

  // Simulate a box that holds at most 18 characters before overflowing
  const fits = (text) => text.length <= 18;

  let page = appendWordsWithPageTurn([], ['So', 'this', 'is', 'my', 'home'], fits);
  assert.deepEqual([...page], ['So', 'this', 'is', 'my', 'home']); // 18 chars -> fits

  // Adding 'lab' exceeds 18 chars -> clears all previous text and starts fresh with ['lab']
  page = appendWordsWithPageTurn(page, ['lab', 'server'], fits);
  assert.deepEqual([...page], ['lab', 'server']);
});

test('isPointInsideBox and isPlayerFullscreen control dotted border auto-hide', () => {
  const { isPointInsideBox, isPlayerFullscreen, DEFAULT_BOX } = loadResizableBox();
  const fakePlayer = {
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 500 }),
    classList: { contains: (cls) => cls === 'ytp-fullscreen' }
  };

  // Inside default box (left: 150..850, top: 360..470)
  assert.equal(isPointInsideBox(500, 400, fakePlayer, DEFAULT_BOX), true);
  // Outside default box (top-left corner of player)
  assert.equal(isPointInsideBox(20, 20, fakePlayer, DEFAULT_BOX), false);

  // Fullscreen detected via class or document.fullscreenElement
  assert.equal(isPlayerFullscreen({}, fakePlayer), true);
  assert.equal(
    isPlayerFullscreen({ fullscreenElement: {} }, { classList: { contains: () => false } }),
    true
  );
  assert.equal(
    isPlayerFullscreen({ fullscreenElement: null }, { classList: { contains: () => false } }),
    false
  );
});

test('50+ px font fills a full horizontal sentence left-to-right instead of showing one word at a time', () => {
  const {
    computeEffectivePageMaxHeight,
    appendWordsWithPageTurn
  } = loadResizableBox();

  // Simulate a 56px font where 1 rendered line is 72px tall inside a 68px inner box
  const availH = 68;
  const singleLineH = 72;
  const effectiveMaxH = computeEffectivePageMaxHeight(availH, singleLineH);
  assert.equal(effectiveMaxH, 72);

  // Mock layout where up to 22 chars fit on 1 line (72px) and >22 chars wraps to 2 lines (144px)
  const fitsFn = (text) => {
    const lines = Math.ceil(text.length / 22);
    const scrollHeight = lines * singleLineH;
    return scrollHeight <= effectiveMaxH + 1;
  };

  // First 4 words fit on 1 horizontal line left-to-right ("This is a full")
  const page1 = appendWordsWithPageTurn([], ['This', 'is', 'a', 'full'], fitsFn);
  assert.deepEqual(Array.from(page1), ['This', 'is', 'a', 'full']);

  // Adding "sentence" wraps onto line 2 (144px > 73px) -> clean page-turn to top-left
  const page2 = appendWordsWithPageTurn(page1, ['sentence', 'here'], fitsFn);
  assert.deepEqual(Array.from(page2), ['sentence', 'here']);
});

test('paginateNewWords preserves every word of a multi-page full-sentence cue (e.g. TED talk) without dropping earlier words', () => {
  const { paginateNewWords, computePageDisplayMs } = loadResizableBox();

  // Simulate a caption box that fits up to 24 characters per page
  const fitsFn = (text) => text.length <= 24;

  // Full 11-word cue arrives at once (typical human-authored YouTube/TED cue)
  const cueWords = [
    'The', 'self-organizing', 'computer', 'course',
    'helps', 'students', 'build', 'a',
    'modern', 'computer', 'today'
  ];

  const pages = paginateNewWords([], cueWords, fitsFn);
  assert.ok(pages.length >= 3, `expected >= 3 pages, got ${pages.length}`);

  // Every single narrated word must appear in exact order with zero drops
  const flattened = pages.flat();
  assert.deepEqual(Array.from(flattened), cueWords);
  for (const page of pages) {
    assert.ok(page.join(' ').length <= 24);
  }

  // Rolling ASR case: current page was already shown, 1 overflowing word immediately turns the page
  const rollingPages = paginateNewWords(['already', 'shown', 'on', 'screen'], ['next'], fitsFn);
  assert.equal(rollingPages.length, 1);
  assert.deepEqual(Array.from(rollingPages[0]), ['next']);

  // Reading pace scales cleanly with playback rate and stays within [800ms, 2400ms]
  assert.equal(computePageDisplayMs(5, 1), 1400);
  assert.equal(computePageDisplayMs(5, 2), 800);
  assert.equal(computePageDisplayMs(20, 1), 2400);
});
