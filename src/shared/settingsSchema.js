/**
 * MargoTint — Unified Settings Schema, Strict Sanitizer & Storage Helpers
 * Zero-PII local-only configuration stored in chrome.storage.local.
 * All caption settings live in one flat unified schema (zero duplicate sandboxes).
 */

export const STORAGE_KEY = 'margotint_settings_v1';

export const THEME_MODES = Object.freeze(['auto', 'light', 'dark']);

export const OUTLINE_PRESET_COLORS = Object.freeze([
  { label: 'None', hex: null },
  { label: 'Black', hex: '#000000' },
  { label: 'White', hex: '#FFFFFF' },
  { label: 'Yellow', hex: '#FFD600' },
  { label: 'Cyan', hex: '#00E5FF' },
  { label: 'Vermilion', hex: '#FF3D00' },
  { label: 'Green', hex: '#00E676' }
]);

export const FONT_FAMILIES = Object.freeze([
  { value: 'casual', label: 'Casual' },
  { value: 'cursive', label: 'Cursive' },
  { value: 'dyslexie', label: 'Dyslexie' },
  { value: 'monospaced-sans', label: 'Monospaced Sans-Serif' },
  { value: 'monospaced-serif', label: 'Monospaced Serif' },
  { value: 'opendyslexic', label: 'OpenDyslexic' },
  { value: 'proportional-sans', label: 'Proportional Sans-Serif' },
  { value: 'proportional-serif', label: 'Proportional Serif' },
  { value: 'small-caps', label: 'Small Capitals' }
]);

export const CAPTION_COLORS = Object.freeze([
  { value: '#FFFFFF', label: 'White' },
  { value: '#FFFF00', label: 'Yellow' },
  { value: '#00FF00', label: 'Green' },
  { value: '#00FFFF', label: 'Cyan' },
  { value: '#0000FF', label: 'Blue' },
  { value: '#FF00FF', label: 'Magenta' },
  { value: '#FF0000', label: 'Red' },
  { value: '#000000', label: 'Black' }
]);

export const BACKGROUND_OPACITIES_PCT = Object.freeze([0, 25, 50, 75, 100]);
export const FONT_OPACITIES_PCT = Object.freeze([25, 50, 75, 100]);

export const CHARACTER_EDGE_STYLES = Object.freeze([
  { value: 'none', label: 'None' },
  { value: 'drop-shadow', label: 'Drop shadow' },
  { value: 'raised', label: 'Raised' },
  { value: 'depressed', label: 'Depressed' }
]);

export const LIMITS = Object.freeze({
  MIN_OUTLINE_THICKNESS_PX: 0,
  MAX_OUTLINE_THICKNESS_PX: 18,
  OUTLINE_THICKNESS_STEP_PX: 0.5,
  MIN_FONT_SIZE_PX: 14,
  MAX_FONT_SIZE_PX: 120,
  FONT_SIZE_STEP_PX: 4
});

export const DEFAULT_CAPTION_BOX = Object.freeze({
  leftPct: 0.15,
  topPct: 0.72,
  widthPct: 0.7,
  heightPct: 0.22
});

export const DEFAULT_SETTINGS = Object.freeze({
  schemaVersion: 2,
  enabled: true,
  // Background & Box
  backgroundColor: '#000000',
  backgroundOpacityPct: 75,
  roundedBackgroundEnabled: true,
  captionBox: DEFAULT_CAPTION_BOX,
  maxFontSizeToBox: false,
  windowColor: '#000000',
  windowOpacityPct: 0,
  // Font & Size
  fontColor: '#FFFFFF',
  fontFamily: 'proportional-sans',
  fontOpacityPct: 100,
  fontSizePx: null,
  // Outline & Edge
  characterEdgeStyle: 'none',
  outlineEnabled: true,
  outlineColor: '#000000',
  outlineThicknessPx: 1.5,
  // App Settings
  themeMode: 'auto'
});

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;
const VALID_FONT_FAMILIES = new Set(FONT_FAMILIES.map((f) => f.value));
const VALID_CAPTION_COLORS = new Set(CAPTION_COLORS.map((c) => c.value));
const VALID_EDGE_STYLES = new Set(CHARACTER_EDGE_STYLES.map((e) => e.value));

function clampNumber(value, min, max, fallbackValue) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallbackValue;
  }
  return Math.min(max, Math.max(min, value));
}

function roundToStep(value, step) {
  return Math.round(value / step) * step;
}

export function sanitizeHexColor(value, fallback = DEFAULT_SETTINGS.outlineColor) {
  if (typeof value !== 'string') {
    return fallback;
  }
  const trimmed = value.trim();
  if (!HEX_COLOR_RE.test(trimmed)) {
    return fallback;
  }
  return trimmed.toUpperCase();
}

export function sanitizeCaptionBox(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  // Percentage floors stay below live 120x44 pixel minima even on 4K/8K frames
  const minW = 0.01;
  const minH = 0.01;

  const widthPct = Number(
    clampNumber(input.widthPct, minW, 1, DEFAULT_CAPTION_BOX.widthPct).toFixed(4)
  );
  const heightPct = Number(
    clampNumber(input.heightPct, minH, 1, DEFAULT_CAPTION_BOX.heightPct).toFixed(4)
  );
  const leftPct = Number(
    clampNumber(
      input.leftPct,
      0,
      Math.max(0, 1 - widthPct),
      Math.min(DEFAULT_CAPTION_BOX.leftPct, Math.max(0, 1 - widthPct))
    ).toFixed(4)
  );
  const topPct = Number(
    clampNumber(
      input.topPct,
      0,
      Math.max(0, 1 - heightPct),
      Math.min(DEFAULT_CAPTION_BOX.topPct, Math.max(0, 1 - heightPct))
    ).toFixed(4)
  );

  return { leftPct, topPct, widthPct, heightPct };
}

export const BOX_NUDGE_STEP = 0.05;

const BOX_NUDGES = Object.freeze({
  up: ['topPct', -BOX_NUDGE_STEP],
  down: ['topPct', BOX_NUDGE_STEP],
  left: ['leftPct', -BOX_NUDGE_STEP],
  right: ['leftPct', BOX_NUDGE_STEP],
  shorter: ['heightPct', -BOX_NUDGE_STEP],
  taller: ['heightPct', BOX_NUDGE_STEP],
  narrower: ['widthPct', -BOX_NUDGE_STEP],
  wider: ['widthPct', BOX_NUDGE_STEP]
});

/**
 * Move or resize the caption box one step, clamped inside the video frame.
 * Keyboard and single-click alternative to dragging (WCAG 2.2 SC 2.1.1, 2.5.7).
 */
export function nudgeCaptionBox(box, action) {
  const safe = sanitizeCaptionBox(box);
  if (!Object.hasOwn(BOX_NUDGES, action)) return safe;
  const [key, delta] = BOX_NUDGES[action];
  return sanitizeCaptionBox({ ...safe, [key]: safe[key] + delta });
}

function pickCaptionColor(val, fallback) {
  const clean = sanitizeHexColor(val, fallback);
  return VALID_CAPTION_COLORS.has(clean) ? clean : fallback;
}

function pickAllowedNum(val, allowed, fallback) {
  return typeof val === 'number' && allowed.includes(val) ? val : fallback;
}

/**
 * Validate and normalize an arbitrary partial or persisted settings object.
 */
export function sanitizeSettings(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};

  const rawOutline = clampNumber(
    input.outlineThicknessPx,
    LIMITS.MIN_OUTLINE_THICKNESS_PX,
    LIMITS.MAX_OUTLINE_THICKNESS_PX,
    DEFAULT_SETTINGS.outlineThicknessPx
  );
  const outlineThicknessPx = Number(
    roundToStep(rawOutline, LIMITS.OUTLINE_THICKNESS_STEP_PX).toFixed(1)
  );

  const outlineEnabled =
    typeof input.outlineEnabled === 'boolean'
      ? input.outlineEnabled
      : outlineThicknessPx > 0;

  let fontSizePx = null;
  if (input.fontSizePx !== null && input.fontSizePx !== undefined) {
    const clampedFont = clampNumber(
      input.fontSizePx,
      LIMITS.MIN_FONT_SIZE_PX,
      LIMITS.MAX_FONT_SIZE_PX,
      NaN
    );
    fontSizePx = Number.isFinite(clampedFont) ? Math.round(clampedFont) : null;
  }

  const themeMode =
    typeof input.themeMode === 'string' && THEME_MODES.includes(input.themeMode)
      ? input.themeMode
      : DEFAULT_SETTINGS.themeMode;

  const fontFamily = VALID_FONT_FAMILIES.has(input.fontFamily)
    ? input.fontFamily
    : DEFAULT_SETTINGS.fontFamily;

  const characterEdgeStyle = VALID_EDGE_STYLES.has(input.characterEdgeStyle)
    ? input.characterEdgeStyle
    : DEFAULT_SETTINGS.characterEdgeStyle;

  return {
    schemaVersion: 2,
    enabled:
      typeof input.enabled === 'boolean' ? input.enabled : DEFAULT_SETTINGS.enabled,
    backgroundColor: pickCaptionColor(
      input.backgroundColor,
      DEFAULT_SETTINGS.backgroundColor
    ),
    backgroundOpacityPct: pickAllowedNum(
      input.backgroundOpacityPct,
      BACKGROUND_OPACITIES_PCT,
      DEFAULT_SETTINGS.backgroundOpacityPct
    ),
    roundedBackgroundEnabled:
      typeof input.roundedBackgroundEnabled === 'boolean'
        ? input.roundedBackgroundEnabled
        : DEFAULT_SETTINGS.roundedBackgroundEnabled,
    captionBox: sanitizeCaptionBox(input.captionBox),
    maxFontSizeToBox:
      typeof input.maxFontSizeToBox === 'boolean'
        ? input.maxFontSizeToBox
        : DEFAULT_SETTINGS.maxFontSizeToBox,
    windowColor: pickCaptionColor(input.windowColor, DEFAULT_SETTINGS.windowColor),
    windowOpacityPct: pickAllowedNum(
      input.windowOpacityPct,
      BACKGROUND_OPACITIES_PCT,
      DEFAULT_SETTINGS.windowOpacityPct
    ),
    fontColor: pickCaptionColor(input.fontColor, DEFAULT_SETTINGS.fontColor),
    fontFamily,
    fontOpacityPct: pickAllowedNum(
      input.fontOpacityPct,
      FONT_OPACITIES_PCT,
      DEFAULT_SETTINGS.fontOpacityPct
    ),
    fontSizePx,
    characterEdgeStyle,
    outlineEnabled,
    outlineColor: sanitizeHexColor(input.outlineColor, DEFAULT_SETTINGS.outlineColor),
    outlineThicknessPx,
    themeMode
  };
}

export async function loadSettings(storageArea = globalThis.chrome?.storage?.local) {
  if (!storageArea || typeof storageArea.get !== 'function') {
    return { ...DEFAULT_SETTINGS };
  }
  const result = await storageArea.get(STORAGE_KEY);
  return sanitizeSettings(result?.[STORAGE_KEY]);
}

// Serializes read-modify-write cycles so overlapping saves never drop a change.
let saveQueue = Promise.resolve();

export function saveSettings(
  partial,
  storageArea = globalThis.chrome?.storage?.local
) {
  const run = saveQueue.then(() => writeSettings(partial, storageArea));
  saveQueue = run.catch(() => {});
  return run;
}

async function writeSettings(partial, storageArea) {
  const current = await loadSettings(storageArea);
  const next = sanitizeSettings({ ...current, ...(partial || {}) });
  if (storageArea && typeof storageArea.set === 'function') {
    await storageArea.set({ [STORAGE_KEY]: next });
  }
  return next;
}
