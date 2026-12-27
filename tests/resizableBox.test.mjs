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

test('EDGE_CURSORS exposes double-headed arrow pointers on all 8 box borders/corners', () => {
  const { EDGE_CURSORS } = loadResizableBox();
  assert.equal(EDGE_CURSORS.n, 'ns-resize');
  assert.equal(EDGE_CURSORS.s, 'ns-resize');
  assert.equal(EDGE_CURSORS.e, 'ew-resize');
  assert.equal(EDGE_CURSORS.w, 'ew-resize');
  assert.equal(EDGE_CURSORS.nw, 'nwse-resize');
  assert.equal(EDGE_CURSORS.se, 'nwse-resize');
  assert.equal(EDGE_CURSORS.ne, 'nesw-resize');
  assert.equal(EDGE_CURSORS.sw, 'nesw-resize');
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

test('binarySearchFontSize finds exact largest font size that fills 100% of the box', () => {
  const { binarySearchFontSize } = loadResizableBox();
  // Simulate text fitting for any size <= 47px
  const best = binarySearchFontSize(10, 200, (px) => px <= 47);
  assert.equal(best, 47);

  // If even minPx overflows, safely returns minPx
  const floor = binarySearchFontSize(10, 200, () => false);
  assert.equal(floor, 10);

  // If everything fits, returns maxPx
  const ceiling = binarySearchFontSize(10, 88, () => true);
  assert.equal(ceiling, 88);
});
