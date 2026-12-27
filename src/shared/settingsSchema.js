/**
 * MargoTint — Settings Schema, Strict Sanitizer & Storage Helpers
 * Zero-PII local-only configuration stored in chrome.storage.local.
 */

export const STORAGE_KEY = 'margotint_settings_v1';

export const THEME_MODES = Object.freeze(['auto', 'light', 'dark']);

export const OUTLINE_PRESET_COLORS = Object.freeze([
  { label: 'Black', hex: '#000000' },
  { label: 'White', hex: '#FFFFFF' },
  { label: 'Yellow', hex: '#FFD600' },
  { label: 'Cyan', hex: '#00E5FF' },
  { label: 'Vermilion', hex: '#FF3D00' },
  { label: 'Green', hex: '#00E676' }
]);

export const LIMITS = Object.freeze({
  MIN_OUTLINE_THICKNESS_PX: 0,
  MAX_OUTLINE_THICKNESS_PX: 6,
  OUTLINE_THICKNESS_STEP_PX: 0.5,
  MIN_FONT_SIZE_PX: 14,
  MAX_FONT_SIZE_PX: 120,
  FONT_SIZE_STEP_PX: 4
});

export const DEFAULT_SETTINGS = Object.freeze({
  schemaVersion: 1,
  enabled: true,
  outlineThicknessPx: 1.5,
  outlineColor: '#000000',
  roundedBackgroundEnabled: true,
  fontSizePx: null, // null = YouTube default until user presses + or -
  showOnPlayerQuickControls: true,
  themeMode: 'auto'
});

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

/**
 * Clamp a finite number between min and max, falling back to fallbackValue.
 */
function clampNumber(value, min, max, fallbackValue) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallbackValue;
  }
  return Math.min(max, Math.max(min, value));
}

/**
 * Round a value to the nearest step (e.g., 0.5px for outline thickness).
 */
function roundToStep(value, step) {
  return Math.round(value / step) * step;
}

/**
 * Validate and sanitize any hex color string strictly to uppercase #RRGGBB.
 */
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

  return {
    schemaVersion: 1,
    enabled:
      typeof input.enabled === 'boolean' ? input.enabled : DEFAULT_SETTINGS.enabled,
    outlineThicknessPx,
    outlineColor: sanitizeHexColor(input.outlineColor, DEFAULT_SETTINGS.outlineColor),
    roundedBackgroundEnabled:
      typeof input.roundedBackgroundEnabled === 'boolean'
        ? input.roundedBackgroundEnabled
        : DEFAULT_SETTINGS.roundedBackgroundEnabled,
    fontSizePx,
    showOnPlayerQuickControls:
      typeof input.showOnPlayerQuickControls === 'boolean'
        ? input.showOnPlayerQuickControls
        : DEFAULT_SETTINGS.showOnPlayerQuickControls,
    themeMode
  };
}

/**
 * Load sanitized settings from chrome.storage.local (or a provided storage adapter).
 */
export async function loadSettings(storageArea = globalThis.chrome?.storage?.local) {
  if (!storageArea || typeof storageArea.get !== 'function') {
    return { ...DEFAULT_SETTINGS };
  }
  const result = await storageArea.get(STORAGE_KEY);
  return sanitizeSettings(result?.[STORAGE_KEY]);
}

/**
 * Merge and save sanitized settings into chrome.storage.local.
 */
export async function saveSettings(
  partial,
  storageArea = globalThis.chrome?.storage?.local
) {
  const current = await loadSettings(storageArea);
  const next = sanitizeSettings({ ...current, ...(partial || {}) });
  if (storageArea && typeof storageArea.set === 'function') {
    await storageArea.set({ [STORAGE_KEY]: next });
  }
  return next;
}
