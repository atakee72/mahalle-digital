import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  RAIL_KINDS, LISTING_TYPES, RAIL_TO_API, API_TO_RAIL, railToApi,
  ITEM_CATEGORY_KEYS, SERVICE_CATEGORY_KEYS, ALL_CATEGORY_KEYS,
  categoryFitsKind, listingSpamContext, checkListingShape, servicePriceLabel, isService, normaliseForKind,
} from './kinds';

const img = ['https://example.com/a.jpg'];
const item = (o: Record<string, unknown> = {}) => ({ listingType: 'sell', category: 'moebel', price: 10, images: img, delivery: 'abholung', ...o });
const svc = (o: Record<string, unknown> = {}) => ({ listingType: 'service', category: 'nachhilfe', priceUnit: 'stunde', price: 20, images: [], ...o });
const EMPTIES = [undefined, null, ''];

test('rail maps are inverse of each other', () => {
  for (const r of RAIL_KINDS) assert.equal(API_TO_RAIL[RAIL_TO_API[r]], r);
  for (const t of LISTING_TYPES) assert.equal(RAIL_TO_API[API_TO_RAIL[t]], t);
  assert.equal(RAIL_KINDS.length, LISTING_TYPES.length);
});

test('railToApi', () => {
  assert.equal(railToApi('dienste'), 'service');
  assert.equal(railToApi('verkaufen'), 'sell');
  assert.equal(railToApi('service'), 'service');
  assert.equal(railToApi('gift'), 'gift');
  assert.equal(railToApi('all'), 'all');
  assert.equal(railToApi(''), 'all');
  assert.equal(railToApi(null), 'all');
  assert.equal(railToApi(undefined), 'all');
  assert.equal(railToApi('nonsense'), 'all');
  assert.equal(railToApi('constructor'), 'all');
});

test('category keys', () => {
  assert.equal(ITEM_CATEGORY_KEYS.length, 13);
  assert.equal(SERVICE_CATEGORY_KEYS.length, 5);
  assert.equal(ALL_CATEGORY_KEYS.length, 18);
  assert.equal(new Set(ALL_CATEGORY_KEYS).size, 18);
});

test('categoryFitsKind', () => {
  assert.ok(categoryFitsKind('sell', 'moebel'));
  assert.ok(categoryFitsKind('gift', 'sonstiges'));
  assert.ok(!categoryFitsKind('sell', 'nachhilfe'));
  assert.ok(categoryFitsKind('service', 'sonstige-dienste'));
  assert.ok(!categoryFitsKind('service', 'moebel'));
  assert.ok(!categoryFitsKind('service', undefined));
  assert.ok(isService('service') && !isService('sell'));
});

test('listingSpamContext', () => {
  assert.equal(listingSpamContext('sell'), 'neighborhood marketplace listing');
  assert.match(listingSpamContext('service'), /service offer/);
});

test('a complete item and a complete service are fine', () => {
  assert.deepEqual(checkListingShape(item()), []);
  assert.deepEqual(checkListingShape(item({ listingType: 'gift', price: 0 })), []);
  assert.deepEqual(checkListingShape(svc()), []);
  assert.deepEqual(checkListingShape(svc({ images: img.concat(img, img, img, img) })), []);
});

test('category mismatch on both sides', () => {
  assert.deepEqual(checkListingShape(item({ category: 'nachhilfe' })), ['category_kind_mismatch']);
  assert.deepEqual(checkListingShape(svc({ category: 'moebel' })), ['category_kind_mismatch']);
});

test('service price unit and price', () => {
  for (const u of EMPTIES) assert.deepEqual(checkListingShape(svc({ priceUnit: u })), ['price_unit_required']);
  assert.deepEqual(checkListingShape(svc({ priceUnit: 'weekly' })), ['price_unit_required']);
  assert.deepEqual(checkListingShape(svc({ priceUnit: 'absprache', price: undefined })), []);
  assert.deepEqual(checkListingShape(svc({ priceUnit: 'absprache', price: 0 })), []);
  for (const u of ['stunde', 'pauschal']) {
    for (const p of [undefined, null, -1, '5']) {
      assert.deepEqual(checkListingShape(svc({ priceUnit: u, price: p })), ['price_required']);
    }
    assert.deepEqual(checkListingShape(svc({ priceUnit: u, price: 0 })), []);
  }
});

test('service refuses item-only fields when they carry a value', () => {
  const cases: Array<[string, string, unknown]> = [
    ['condition', 'condition_not_allowed', 'good'],
    ['delivery', 'delivery_not_allowed', 'abholung'],
    ['exchangeFor', 'exchange_for_not_allowed', 'a bike'],
    ['originalPrice', 'original_price_not_allowed', 0],
  ];
  for (const [field, code, val] of cases) {
    for (const e of EMPTIES) assert.deepEqual(checkListingShape(svc({ [field]: e })), [], `${field} empty`);
    assert.deepEqual(checkListingShape(svc({ [field]: val })), [code]);
  }
  assert.deepEqual(checkListingShape(svc({ specs: undefined })), []);
  assert.deepEqual(checkListingShape(svc({ specs: {} })), []);
  assert.deepEqual(checkListingShape(svc({ specs: { farbe: '' } })), []);
  assert.deepEqual(checkListingShape(svc({ specs: { farbe: 'rot' } })), ['specs_not_allowed']);
});

test('item refuses a price unit; needs photo, delivery, price rules', () => {
  for (const e of EMPTIES) assert.deepEqual(checkListingShape(item({ priceUnit: e })), []);
  assert.deepEqual(checkListingShape(item({ priceUnit: 'stunde' })), ['price_unit_not_allowed']);
  assert.deepEqual(checkListingShape(item({ images: [] })), ['images_required']);
  assert.deepEqual(checkListingShape(item({ images: undefined })), ['images_required']);
  for (const e of EMPTIES) assert.deepEqual(checkListingShape(item({ delivery: e })), ['delivery_required']);
  assert.deepEqual(checkListingShape(item({ price: undefined })), ['price_required']);
  assert.deepEqual(checkListingShape(item({ price: 0 })), ['price_required']);
  assert.deepEqual(checkListingShape(item({ price: 0.01 })), []);
  assert.deepEqual(checkListingShape(item({ listingType: 'gift', price: 5 })), ['price_not_allowed']);
  assert.deepEqual(checkListingShape(item({ listingType: 'exchange', price: 5 })), ['price_not_allowed']);
  assert.deepEqual(checkListingShape(item({ listingType: 'exchange', price: undefined })), []);
});

test('servicePriceLabel', () => {
  assert.deepEqual(servicePriceLabel({ price: 25, priceUnit: 'absprache' }), { kind: 'absprache', amount: null });
  assert.deepEqual(servicePriceLabel({ price: 0, priceUnit: 'stunde' }), { kind: 'kostenlos', amount: null });
  assert.deepEqual(servicePriceLabel({ price: 0, priceUnit: 'pauschal' }), { kind: 'kostenlos', amount: null });
  assert.deepEqual(servicePriceLabel({ price: 25, priceUnit: 'stunde' }), { kind: 'stunde', amount: 25 });
  assert.deepEqual(servicePriceLabel({ price: 25, priceUnit: 'pauschal' }), { kind: 'pauschal', amount: 25 });
  assert.deepEqual(servicePriceLabel({ price: null, priceUnit: 'stunde' }), { kind: 'kostenlos', amount: null });
});

test('normaliseForKind: service drops item fields, absprache zeroes the price', () => {
  const stale = { listingType: 'service', priceUnit: 'absprache', price: 10, delivery: 'abholung', condition: 'neu', specs: { a: 1 }, exchangeFor: 'x', originalPrice: 5 };
  const n = normaliseForKind(stale);
  assert.deepEqual(n.unset.sort(), ['condition', 'delivery', 'exchangeFor', 'originalPrice', 'specs']);
  assert.deepEqual(n.set, { price: 0 });
  const h = normaliseForKind({ listingType: 'service', priceUnit: 'stunde', price: 10, delivery: null, condition: '' });
  assert.deepEqual(h, { set: {}, unset: [] });
});

test('normaliseForKind: item drops priceUnit', () => {
  assert.deepEqual(normaliseForKind({ listingType: 'sell', priceUnit: 'stunde', price: 10 }), { set: {}, unset: ['priceUnit'] });
  assert.deepEqual(normaliseForKind({ listingType: 'sell', price: 10, exchangeFor: 'x' }), { set: {}, unset: ['exchangeFor'] });
  assert.deepEqual(normaliseForKind({ listingType: 'sell', price: 10 }), { set: {}, unset: [] });
});

test('normaliseForKind: gift and exchange zero the price and drop originalPrice', () => {
  assert.deepEqual(normaliseForKind({ listingType: 'gift', price: 10, originalPrice: 20, exchangeFor: 'x', priceUnit: 'pauschal' }).unset.sort(), ['exchangeFor', 'originalPrice', 'priceUnit']);
  assert.deepEqual(normaliseForKind({ listingType: 'gift', price: 10 }).set, { price: 0 });
  const ex = normaliseForKind({ listingType: 'exchange', price: 10, originalPrice: 20, exchangeFor: 'x' });
  assert.deepEqual(ex.set, { price: 0 });
  assert.deepEqual(ex.unset, ['originalPrice']);
});

test('normaliseForKind: a category of the other kind is dropped, a fitting one stays', () => {
  const a = normaliseForKind({ listingType: 'service', category: 'moebel', priceUnit: 'absprache' });
  assert.ok(a.unset.includes('category'));
  const b = normaliseForKind({ listingType: 'sell', category: 'nachhilfe', price: 5 });
  assert.ok(b.unset.includes('category'));
  const c = normaliseForKind({ listingType: 'service', category: 'nachhilfe', priceUnit: 'absprache' });
  assert.ok(!c.unset.includes('category'));
  const d = normaliseForKind({ listingType: 'sell', category: '', price: 5 });
  assert.ok(!d.unset.includes('category'));
});

test('listingSpamContext: a service keeps the ad and scam classes named', () => {
  const s = listingSpamContext('service');
  assert.match(s, /ad_promotional/);
  assert.match(s, /scam/);
  assert.equal(listingSpamContext('sell'), 'neighborhood marketplace listing');
});
