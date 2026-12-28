/**
 * Unified Phase 3 Cross-AI 4-Way Triage Regression Suite
 * Covers verified defects reconciled from Claude Code, Grok Build, and GitHub Copilot.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';

import { compileSearchQuery } from '../src/shared/searchQueryParser.js';
import {
  DEFAULT_CAPTION_BOX,
  loadSettings,
  nudgeCaptionBox,
  sanitizeCaptionBox,
  sanitizeSettings,
  saveSettings
} from '../src/shared/settingsSchema.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function loadContentNs() {
  const sandbox = { globalThis: {} };
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  for (const rel of [
    'src/content/selectors.js',
    'src/content/settingsGuard.js',
    'src/content/resizableBox.js'
  ]) {
    vm.runInContext(read(rel), ctx, { filename: rel });
  }
  return sandbox.__MARGOTINT__;
}

test('Triage-1: linear-time wildcard search prevents ReDoS, stack overflow, and stray ) drops', () => {
  const start = performance.now();
  assert.equal(compileSearchQuery(`${'*a'.repeat(40)}!`)('a'.repeat(400)), false);
  assert.equal(compileSearchQuery(`${'*'.repeat(40)}zzz`)('a'.repeat(40)), false);
  assert.ok(performance.now() - start < 200, 'wildcard search must stay interactive');

  assert.doesNotThrow(() => compileSearchQuery(`${'('.repeat(20000)}a`));
  assert.equal(compileSearchQuery('privacy) AND zzz')('privacy'), false);
  assert.equal(compileSearchQuery('\u201Ccaption box\u201D')('box caption'), false);
  assert.equal(compileSearchQuery('outlin*')('Caption Outlines'), true);
});

test('Triage-2: sanitizeCaptionBox preserves 1920x1080 pixel-minimum resize without snap-back', () => {
  const { resizableBox } = loadContentNs();
  const shrunkW = resizableBox.computeResizedBox(
    resizableBox.DEFAULT_BOX,
    'e',
    -2000,
    0,
    1920,
    1080
  );
  const shrunkH = resizableBox.computeResizedBox(
    resizableBox.DEFAULT_BOX,
    's',
    0,
    -2000,
    1920,
    1080
  );
  assert.equal(shrunkW.widthPct, 0.0625);
  assert.equal(shrunkH.heightPct, 0.0407);
  assert.equal(resizableBox.sanitizeBox(shrunkW).widthPct, 0.0625);
  assert.equal(sanitizeCaptionBox(shrunkW).widthPct, 0.0625);
  assert.equal(sanitizeCaptionBox(shrunkH).heightPct, 0.0407);
});

test('Triage-3: settingsGuard mirrors settingsSchema and rejects CSS/font injection', () => {
  const { settingsGuard } = loadContentNs();
  const dirty = {
    outlineColor: 'red; } body { display:none',
    fontFamily: 'url(https://evil.example)',
    backgroundOpacityPct: 33,
    captionBox: { leftPct: -1, topPct: 9, widthPct: 0.02, heightPct: 0.02 },
    fontSizePx: 10
  };
  const fromGuard = JSON.parse(JSON.stringify(settingsGuard.sanitizeSettings(dirty)));
  const fromSchema = sanitizeSettings(dirty);
  assert.deepEqual(fromGuard, fromSchema);
  assert.equal(fromGuard.outlineColor, '#000000');
  assert.equal(fromGuard.fontFamily, 'proportional-sans');
  assert.equal(fromGuard.fontSizePx, 14);
});

test('Triage-4: overlapping saveSettings calls serialize cleanly without dropping changes', async () => {
  const data = {};
  const area = {
    get: async (k) => structuredClone({ [k]: data[k] }),
    set: async (o) => void Object.assign(data, o)
  };
  await Promise.all([
    saveSettings({ fontColor: '#FF0000' }, area),
    saveSettings({ fontFamily: 'casual' }, area)
  ]);
  const saved = await loadSettings(area);
  assert.deepEqual([saved.fontColor, saved.fontFamily], ['#FF0000', 'casual']);
});

test('Triage-5: WCAG 2.2 keyboard nudge controls clamp strictly inside video frame', () => {
  assert.equal(nudgeCaptionBox(DEFAULT_CAPTION_BOX, 'up').topPct, 0.67);
  assert.equal(nudgeCaptionBox(DEFAULT_CAPTION_BOX, 'narrower').widthPct, 0.65);
  assert.deepEqual(nudgeCaptionBox(DEFAULT_CAPTION_BOX, 'toString'), {
    ...DEFAULT_CAPTION_BOX
  });

  const buttons = [
    ...read('src/popup/popup.html').matchAll(/data-box-nudge="(\w+)" aria-label="[^"]+"/g)
  ];
  assert.equal(buttons.length, 8);
});

test('Triage-6: fullscreen hides alternating dotted frame and disables invisible drag handles', () => {
  const { resizableBox } = loadContentNs();
  const css = resizableBox.buildOverlayCss();
  assert.match(css, /\.frame\.is-fullscreen\s*\{[\s\S]*border-color:\s*transparent !important/);
  assert.match(css, /\.frame\.is-fullscreen \.edge\s*\{[\s\S]*pointer-events:\s*none !important/);
});

test('Triage-7: manifest sets strict CSP, Chrome 123 floor, trademark-safe name, and settingsGuard', () => {
  const manifest = JSON.parse(read('manifest.json'));
  assert.equal(manifest.name, 'MargoTint');
  assert.equal(manifest.minimum_chrome_version, '123');
  const csp = manifest.content_security_policy?.extension_pages || '';
  assert.match(csp, /default-src 'none'/);
  assert.match(csp, /script-src 'self'/);
  assert.match(csp, /object-src 'none'/);
  assert.ok(manifest.content_scripts[0].js.includes('src/content/settingsGuard.js'));
});

test('Triage-8: build script neutralizes comment/HTML injection and omits inline styles', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'margotint-triage-'));
  try {
    for (const item of ['manifest.json', 'src', 'assets', 'scripts']) {
      fs.cpSync(path.join(ROOT, item), path.join(tmp, item), { recursive: true });
    }
    const zip = path.join(tmp, 'dist/cws/margotint-cws-v0.1.0.zip');
    const env = { ...process.env, CWS_PUBLISHER_NAME: '', CWS_PUBLISHER_EMAIL: '' };
    execFileSync(
      process.execPath,
      [
        path.join(tmp, 'scripts/build.mjs'),
        '--cws-publisher',
        "*/ throw 1; /* $'",
        '--cws-email',
        'contributors@users.noreply.github.com'
      ],
      { env }
    );
    const show = (f) => execFileSync('unzip', ['-p', zip, f], { encoding: 'utf8' });
    assert.doesNotThrow(() => new vm.Script(show('src/content/selectors.js')).runInNewContext());
    const html = show('src/popup/popup.html');
    assert.equal(html.match(/<\/html>/g).length, 1);
    assert.doesNotMatch(html, /\sstyle=/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Triage-9: governance docs match current features and omit removed quick-control strip', () => {
  const privacy = read('docs/PRIVACY.md');
  const readme = read('README.md');
  assert.equal(privacy.includes('showOnPlayerQuickControls'), false);
  assert.match(privacy, /reads the caption text/);
  assert.doesNotMatch(readme, /6\.0 px|Quick-Control/);
});
