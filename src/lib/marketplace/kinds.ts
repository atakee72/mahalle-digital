// Shared, dependency-free rules for the four marketplace kinds.
// Safe for server code AND Svelte islands: no zod, no mongodb, no auth.

export const LISTING_TYPES = ['sell', 'exchange', 'gift', 'service'] as const;
export type ListingTypeKey = (typeof LISTING_TYPES)[number];

export const RAIL_KINDS = ['verkaufen', 'tausch', 'verschenken', 'dienste'] as const;
export type RailKind = (typeof RAIL_KINDS)[number];

export const RAIL_TO_API: Record<RailKind, ListingTypeKey> = {
  verkaufen: 'sell',
  tausch: 'exchange',
  verschenken: 'gift',
  dienste: 'service',
};

export const API_TO_RAIL: Record<ListingTypeKey, RailKind> = {
  sell: 'verkaufen',
  exchange: 'tausch',
  gift: 'verschenken',
  service: 'dienste',
};

/** Rail key (or API value) → API value; anything unknown → 'all'. */
export function railToApi(raw: string | null | undefined): ListingTypeKey | 'all' {
  if (!raw) return 'all';
  if (Object.prototype.hasOwnProperty.call(RAIL_TO_API, raw)) return RAIL_TO_API[raw as RailKind];
  if ((LISTING_TYPES as readonly string[]).includes(raw)) return raw as ListingTypeKey;
  return 'all';
}

export const ITEM_CATEGORY_KEYS = [
  'moebel',
  'garten',
  'werkzeug',
  'kleidung',
  'medien',
  'elektronik',
  'fahrrad',
  'pflanze',
  'kinder',
  'spielzeug',
  'handgemacht',
  'sport',
  'sonstiges',
] as const;

export const SERVICE_CATEGORY_KEYS = [
  'nachhilfe',
  'reparatur',
  'haushalt',
  'betreuung',
  'sonstige-dienste',
] as const;

export const ALL_CATEGORY_KEYS = [...ITEM_CATEGORY_KEYS, ...SERVICE_CATEGORY_KEYS] as const;

export const PRICE_UNITS = ['stunde', 'pauschal', 'absprache'] as const;
export type PriceUnit = (typeof PRICE_UNITS)[number];

export function isService(type: unknown): boolean {
  return type === 'service';
}

/** A service takes a service category; every other kind takes an item category. */
export function categoryFitsKind(type: unknown, category: unknown): boolean {
  if (typeof category !== 'string') return false;
  return isService(type)
    ? (SERVICE_CATEGORY_KEYS as readonly string[]).includes(category)
    : (ITEM_CATEGORY_KEYS as readonly string[]).includes(category);
}

export function listingSpamContext(type: unknown): string {
  return isService(type)
    ? 'neighborhood service offer on a community marketplace. A neighbour or a LOCAL business offering its own service in person (paid or free) is legitimate. Still classify as ad_promotional: non-local or online businesses, franchise or chain ads, affiliate, referral or app links, generic product sales; and as scam: work-from-home or earn-money offers, loans, crypto or investment, recruiting or MLM, requests for upfront payment or personal data'
    : 'neighborhood marketplace listing';
}

const has = (v: unknown): boolean => v !== undefined && v !== null && v !== '';

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function hasSpecValue(specs: unknown): boolean {
  if (!specs || typeof specs !== 'object') return false;
  return Object.values(specs as Record<string, unknown>).some(has);
}

export type ListingShapeInput = {
  listingType?: unknown;
  category?: unknown;
  price?: unknown;
  priceUnit?: unknown;
  images?: unknown;
  delivery?: unknown;
  condition?: unknown;
  specs?: unknown;
  exchangeFor?: unknown;
  originalPrice?: unknown;
};

/** The ONE rule for a complete, publishable listing. Empty array = fine. */
export function checkListingShape(l: ListingShapeInput): string[] {
  const issues: string[] = [];
  const type = l.listingType;
  if (!categoryFitsKind(type, l.category)) issues.push('category_kind_mismatch');

  if (isService(type)) {
    const unit = l.priceUnit;
    const unitOk = typeof unit === 'string' && (PRICE_UNITS as readonly string[]).includes(unit);
    if (!unitOk) issues.push('price_unit_required');
    else if ((unit === 'stunde' || unit === 'pauschal') && !(isNum(l.price) && l.price >= 0)) {
      issues.push('price_required');
    }
    if (has(l.condition)) issues.push('condition_not_allowed');
    if (hasSpecValue(l.specs)) issues.push('specs_not_allowed');
    if (has(l.delivery)) issues.push('delivery_not_allowed');
    if (has(l.exchangeFor)) issues.push('exchange_for_not_allowed');
    if (has(l.originalPrice)) issues.push('original_price_not_allowed');
    return issues;
  }

  if (has(l.priceUnit)) issues.push('price_unit_not_allowed');
  if (!Array.isArray(l.images) || l.images.length === 0) issues.push('images_required');
  if (!has(l.delivery)) issues.push('delivery_required');
  if (type === 'sell' && !(isNum(l.price) && l.price >= 0.01)) issues.push('price_required');
  if ((type === 'gift' || type === 'exchange') && isNum(l.price) && l.price > 0) {
    issues.push('price_not_allowed');
  }
  return issues;
}

/** The field an issue code belongs to (for validation error paths). */
export function shapeIssueField(code: string): string {
  switch (code) {
    case 'category_kind_mismatch': return 'category';
    case 'price_unit_required':
    case 'price_unit_not_allowed': return 'priceUnit';
    case 'exchange_for_not_allowed': return 'exchangeFor';
    case 'original_price_not_allowed': return 'originalPrice';
    default: return code.replace(/_(not_allowed|required)$/, '');
  }
}

/** Pure price decision for a service; the UI maps `kind` to words. */
export function servicePriceLabel(l: {
  price?: number | null;
  priceUnit?: string | null;
}): { kind: 'absprache' | 'kostenlos' | 'stunde' | 'pauschal'; amount: number | null } {
  if (l.priceUnit === 'absprache') return { kind: 'absprache', amount: null };
  const price = typeof l.price === 'number' && Number.isFinite(l.price) ? l.price : 0;
  if (price <= 0) return { kind: 'kostenlos', amount: null };
  return { kind: l.priceUnit === 'pauschal' ? 'pauschal' : 'stunde', amount: price };
}

/**
 * What a listing of its kind must drop or reset so no field of an old kind
 * survives a kind change. Only fields that carry a value are listed in `unset`.
 */
export function normaliseForKind(l: ListingShapeInput): {
  set: Record<string, unknown>;
  unset: string[];
} {
  const set: Record<string, unknown> = {};
  const unset: string[] = [];
  const drop = (...keys: (keyof ListingShapeInput)[]) => {
    for (const k of keys) if (has(l[k])) unset.push(k);
  };
  const type = l.listingType;
  // A category of the other kind cannot stay (an item category on a service or the reverse).
  if (has(l.category) && !categoryFitsKind(type, l.category)) unset.push('category');
  if (isService(type)) {
    drop('delivery', 'condition', 'specs', 'exchangeFor', 'originalPrice');
    if (l.priceUnit === 'absprache') set.price = 0;
    return { set, unset };
  }
  drop('priceUnit');
  if (type === 'gift' || type === 'exchange') {
    set.price = 0;
    drop('originalPrice');
  }
  if (type === 'sell' || type === 'gift') drop('exchangeFor');
  return { set, unset };
}
