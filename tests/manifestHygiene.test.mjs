import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

test('manifest.json satisfies MV3, <=132-char summary, no author key, and unassigned shortcuts', () => {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8')
  );

  assert.equal(manifest.manifest_version, 3);
  assert.ok(manifest.description.length <= 132, 'Description must be <= 132 chars');
  assert.equal('author' in manifest, false, 'Deprecated author key must be omitted');
  assert.deepEqual(manifest.permissions, ['storage']);
  assert.deepEqual(manifest.content_scripts?.[0]?.matches, [
    'https://www.youtube.com/*',
    'https://m.youtube.com/*'
  ]);

  for (const [cmdName, cmdConfig] of Object.entries(manifest.commands || {})) {
    assert.equal(
      'suggested_key' in cmdConfig,
      false,
      `Command "${cmdName}" must remain unassigned by default`
    );
  }
});

test('popup.html omits prohibited Help items and sorts Help items alphabetically', () => {
  const html = fs.readFileSync(path.join(ROOT, 'src/popup/popup.html'), 'utf8');
  assert.equal(/Insert Search Operator/i.test(html), false);
  assert.equal(/Search Operator &amp; Command Reference/i.test(html), false);

  const titles = Array.from(html.matchAll(/data-help-title="([^"]+)"/g)).map(
    (m) => m[1]
  );
  const sorted = [...titles].sort((a, b) => a.localeCompare(b));
  assert.deepEqual(titles, sorted);

  // Separate YouTube Default Captions Settings section must be removed
  assert.equal(/YouTube Default Captions Settings/i.test(html), false);

  // Font Size uses numeric-only "Enter px" textbox instead of 3 buttons
  assert.match(html, /id="font-size-input"/);
  assert.match(html, /placeholder="Enter px"/);
  assert.equal(/id="btn-font-decrease"/.test(html), false);
});
