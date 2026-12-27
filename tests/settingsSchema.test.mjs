import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_SETTINGS,
  STORAGE_KEY,
  sanitizeHexColor,
  sanitizeSettings,
  loadSettings,
  saveSettings
} from '../src/shared/settingsSchema.js';

function createMemoryStorage() {
  const store = new Map();
  return {
    async get(key) {
      return { [key]: store.get(key) };
    },
    async set(obj) {
      for (const [k, v] of Object.entries(obj)) {
        store.set(k, v);
      }
    }
  };
}

test('sanitizeHexColor accepts valid 6-digit hex and rejects CSS injection', () => {
  assert.equal(sanitizeHexColor('#00e5ff'), '#00E5FF');
  assert.equal(sanitizeHexColor('  #ff3d00  '), '#FF3D00');
  assert.equal(sanitizeHexColor('#FFF'), DEFAULT_SETTINGS.outlineColor);
  assert.equal(sanitizeHexColor('red; background:url(evil)'), DEFAULT_SETTINGS.outlineColor);
  assert.equal(sanitizeHexColor(null), DEFAULT_SETTINGS.outlineColor);
});

test('sanitizeSettings clamps outline thickness, font size, and validates themeMode', () => {
  const result = sanitizeSettings({
    enabled: false,
    outlineThicknessPx: 99,
    outlineColor: '#ffd600',
    roundedBackgroundEnabled: false,
    fontSizePx: 6,
    showOnPlayerQuickControls: false,
    themeMode: 'dark'
  });

  assert.equal(result.enabled, false);
  assert.equal(result.outlineThicknessPx, 6);
  assert.equal(result.outlineColor, '#FFD600');
  assert.equal(result.roundedBackgroundEnabled, false);
  assert.equal(result.fontSizePx, 14);
  assert.equal(result.showOnPlayerQuickControls, false);
  assert.equal(result.themeMode, 'dark');
});

test('sanitizeSettings rounds outline thickness to 0.5px increments and rejects invalid themes', () => {
  const result = sanitizeSettings({
    outlineThicknessPx: 2.3,
    fontSizePx: 400,
    themeMode: 'neon-rainbow'
  });

  assert.equal(result.outlineThicknessPx, 2.5);
  assert.equal(result.fontSizePx, 120);
  assert.equal(result.themeMode, 'auto');
});

test('loadSettings and saveSettings persist sanitized state in storage adapter', async () => {
  const storage = createMemoryStorage();
  const initial = await loadSettings(storage);
  assert.deepEqual(initial, DEFAULT_SETTINGS);

  const saved = await saveSettings(
    { themeMode: 'dark', outlineThicknessPx: 3, outlineColor: '#00e676' },
    storage
  );
  assert.equal(saved.themeMode, 'dark');
  assert.equal(saved.outlineThicknessPx, 3);
  assert.equal(saved.outlineColor, '#00E676');

  const reloaded = await loadSettings(storage);
  assert.deepEqual(reloaded, saved);
  const raw = await storage.get(STORAGE_KEY);
  assert.equal(raw[STORAGE_KEY].themeMode, 'dark');
});
