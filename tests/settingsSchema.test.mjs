import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_SETTINGS,
  FONT_FAMILIES,
  OUTLINE_PRESET_COLORS,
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
  assert.equal(result.outlineThicknessPx, 18);
  assert.equal(result.outlineColor, '#FFD600');
  assert.equal(result.roundedBackgroundEnabled, false);
  assert.equal(result.fontSizePx, 14);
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

test('sanitizeSettings validates unified built-in caption options with Outline None left of Black and 18px max', () => {
  assert.equal(OUTLINE_PRESET_COLORS.length, 7);
  assert.equal(OUTLINE_PRESET_COLORS[0].label, 'None');
  assert.equal(OUTLINE_PRESET_COLORS[0].hex, null);
  assert.equal(OUTLINE_PRESET_COLORS[1].label, 'Black');

  const valid = sanitizeSettings({
    fontFamily: 'small-caps',
    fontColor: '#ffff00',
    backgroundColor: '#0000ff',
    backgroundOpacityPct: 50,
    windowColor: '#ff0000',
    windowOpacityPct: 25,
    characterEdgeStyle: 'raised',
    fontOpacityPct: 75,
    maxFontSizeToBox: true,
    outlineEnabled: false,
    outlineThicknessPx: 18
  });
  assert.equal(valid.fontFamily, 'small-caps');
  assert.equal(valid.fontColor, '#FFFF00');
  assert.equal(valid.backgroundColor, '#0000FF');
  assert.equal(valid.backgroundOpacityPct, 50);
  assert.equal(valid.windowColor, '#FF0000');
  assert.equal(valid.windowOpacityPct, 25);
  assert.equal(valid.characterEdgeStyle, 'raised');
  assert.equal(valid.fontOpacityPct, 75);
  assert.equal(valid.maxFontSizeToBox, true);
  assert.equal(valid.outlineEnabled, false);
  assert.equal(valid.outlineThicknessPx, 18);
  assert.equal('youtubeCaptionOptions' in valid, false);

  const invalid = sanitizeSettings({
    fontFamily: 'url(evil)',
    fontColor: '#123456',
    backgroundOpacityPct: 33,
    windowOpacityPct: -10,
    characterEdgeStyle: 'drop-table',
    fontOpacityPct: 0
  });
  assert.equal(invalid.fontFamily, 'proportional-sans');
  assert.equal(invalid.fontColor, '#FFFFFF');
  assert.equal(invalid.backgroundOpacityPct, 75);
  assert.equal(invalid.windowOpacityPct, 0);
  assert.equal(invalid.characterEdgeStyle, 'none');
  assert.equal(invalid.fontOpacityPct, 100);
});

test('FONT_FAMILIES includes OpenDyslexic and Dyslexie, stays sorted alphabetically, and keeps default unchanged', () => {
  const labels = FONT_FAMILIES.map((f) => f.label);
  const sorted = [...labels].sort((a, b) => a.localeCompare(b));
  assert.deepEqual(labels, sorted);
  assert.ok(labels.includes('OpenDyslexic'));
  assert.ok(labels.includes('Dyslexie'));
  assert.equal(DEFAULT_SETTINGS.fontFamily, 'proportional-sans');

  assert.equal(sanitizeSettings({ fontFamily: 'opendyslexic' }).fontFamily, 'opendyslexic');
  assert.equal(sanitizeSettings({ fontFamily: 'dyslexie' }).fontFamily, 'dyslexie');
});
