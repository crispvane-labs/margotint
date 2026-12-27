import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = path.resolve(import.meta.dirname, '..');

function loadQuickPill() {
  const sandbox = {
    globalThis: {},
    matchMedia: () => ({ matches: false })
  };
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  const code = fs.readFileSync(path.join(ROOT, 'src/content/quickPill.js'), 'utf8');
  vm.runInContext(code, ctx, { filename: 'src/content/quickPill.js' });
  return sandbox.__MARGOTINT__.quickPill;
}

function createFakeEl(tag) {
  const listeners = new Map();
  const attrs = new Map();
  const classes = new Set();
  const el = {
    tagName: tag.toUpperCase(),
    id: '',
    type: '',
    className: '',
    textContent: '',
    disabled: false,
    parentNode: null,
    children: [],
    shadowChildren: [],
    classList: {
      toggle(name, force) {
        if (force) classes.add(name);
        else classes.delete(name);
      },
      contains(name) {
        return classes.has(name);
      }
    },
    setAttribute(k, v) {
      attrs.set(k, String(v));
    },
    getAttribute(k) {
      return attrs.get(k) ?? null;
    },
    appendChild(child) {
      child.parentNode = this;
      this.children.push(child);
      return child;
    },
    remove() {
      if (this.parentNode) {
        this.parentNode.children = this.parentNode.children.filter((c) => c !== this);
        this.parentNode = null;
      }
    },
    addEventListener(name, fn) {
      const list = listeners.get(name) || [];
      list.push(fn);
      listeners.set(name, list);
    },
    dispatch(name, event = { stopPropagation() {} }) {
      for (const fn of listeners.get(name) || []) {
        fn(event);
      }
    },
    attachShadow() {
      return {
        appendChild(child) {
          el.shadowChildren.push(child);
          return child;
        }
      };
    }
  };
  return el;
}

function createFakeDoc() {
  return {
    createElement(tag) {
      return createFakeEl(tag);
    },
    getElementById() {
      return null;
    }
  };
}

test('quickPill mounts inside player, syncs active ✓ BG state, and routes click actions', () => {
  const quickPill = loadQuickPill();
  const doc = createFakeDoc();
  const player = createFakeEl('div');
  const actions = [];

  const res = quickPill.syncQuickPill(
    doc,
    player,
    { enabled: true, showOnPlayerQuickControls: true, roundedBackgroundEnabled: true, themeMode: 'dark' },
    { playerWidth: 854, playerHeight: 480, effectiveFontSizePx: 28, atMinFontSize: false, atMaxFontSize: false },
    (action) => actions.push(action)
  );

  assert.equal(res.mounted, true);
  assert.equal(res.theme, 'dark');
  assert.equal(res.readout, '28px');
  assert.equal(player.children.length, 1);

  const host = player.children[0];
  const pill = host.shadowChildren[1];
  const [btnSmaller, , btnLarger, btnBg] = pill.children;

  assert.equal(btnBg.textContent, '✓ BG');
  btnSmaller.dispatch('click');
  btnLarger.dispatch('click');
  btnBg.dispatch('click');
  assert.deepEqual(actions, ['font-decrease', 'font-increase', 'toggle-bg']);
});

test('quickPill unmounts cleanly when disabled or on narrow miniplayer (<320px)', () => {
  const quickPill = loadQuickPill();
  const doc = createFakeDoc();
  const player = createFakeEl('div');

  quickPill.syncQuickPill(
    doc,
    player,
    { enabled: true, showOnPlayerQuickControls: true },
    { playerWidth: 640, playerHeight: 360 },
    () => {}
  );
  assert.equal(player.children.length, 1);

  // Narrow miniplayer suppresses pill cleanly
  const narrow = quickPill.syncQuickPill(
    doc,
    player,
    { enabled: true, showOnPlayerQuickControls: true },
    { playerWidth: 280, playerHeight: 160 },
    () => {}
  );
  assert.equal(narrow.mounted, false);
  assert.equal(player.children.length, 0);

  // Re-mount then disable via Settings toggle
  quickPill.syncQuickPill(
    doc,
    player,
    { enabled: true, showOnPlayerQuickControls: true },
    { playerWidth: 640, playerHeight: 360 },
    () => {}
  );
  assert.equal(player.children.length, 1);

  const hidden = quickPill.syncQuickPill(
    doc,
    player,
    { enabled: true, showOnPlayerQuickControls: false },
    { playerWidth: 640, playerHeight: 360 },
    () => {}
  );
  assert.equal(hidden.mounted, false);
  assert.equal(player.children.length, 0);
});
