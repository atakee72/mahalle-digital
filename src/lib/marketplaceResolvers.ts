import { ALL_CATEGORY_KEYS } from './marketplace/kinds';

const KIOSK_CATEGORY_KEYS: readonly string[] = ALL_CATEGORY_KEYS;

// Pure function — no MongoDB, no auth. Safe for both server + client imports.
export function resolveCategory(raw: string | null | undefined) {
  if (!raw) return { key: null, token: null, label: null, legacy: false };
  if (KIOSK_CATEGORY_KEYS.includes(raw)) {
    return { key: raw, token: `--cat-${raw}`, label: raw, legacy: false as const };
  }
  // Legacy passthrough — no color, no chip
  return { key: 'legacy' as const, token: '--k-ink-mute', label: raw, legacy: true as const };
}
