import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CATEGORIES,
  CATEGORY_ORDER,
  MAX_EVENT_CATEGORIES,
  eventCategories,
  eventMatchesCategories,
  normalizeSecondCategory,
  splitFill,
  toggleCategory
} from './categories';
import { EVENT_CATEGORY_VALUES } from '../../schemas/forum.schema';

test('the schema accepts exactly the categories the calendar knows', () => {
  assert.deepEqual([...EVENT_CATEGORY_VALUES], CATEGORY_ORDER);
});

test('nine categories, each with a colour, a sign and a text colour', () => {
  assert.equal(CATEGORY_ORDER.length, 9);
  assert.deepEqual(CATEGORY_ORDER.slice(0, 6), ['kiez', 'oeffentlich', 'markt', 'kultur', 'sport', 'sonstiges']);
  const glyphs = new Set<string>();
  const colors = new Set<string>();
  for (const c of CATEGORY_ORDER) {
    const s = CATEGORIES[c];
    assert.match(s.color, /^#[0-9a-f]{6}$/);
    assert.ok(s.glyph.length > 0);
    glyphs.add(s.glyph);
    colors.add(s.color);
  }
  assert.equal(glyphs.size, 9);
  assert.equal(colors.size, 9);
});

test('an event has one or two categories, the main one first', () => {
  assert.deepEqual(eventCategories({ category: 'sport' }), ['sport']);
  assert.deepEqual(eventCategories({ category: 'sport', category2: 'kinder' }), ['sport', 'kinder']);
  // old events without a category are Kiez, as before
  assert.deepEqual(eventCategories({}), ['kiez']);
  // junk and a doubled value never show
  assert.deepEqual(eventCategories({ category: 'sport', category2: 'sport' }), ['sport']);
  assert.deepEqual(eventCategories({ category: 'sport', category2: 'nonsense' }), ['sport']);
  assert.deepEqual(eventCategories({ category: 'nonsense', category2: 'kinder' }), ['kiez', 'kinder']);
});

test('the filter finds an event under either of its categories', () => {
  const ev = { category: 'sport', category2: 'kinder' };
  assert.equal(eventMatchesCategories(ev, new Set(['kinder'])), true);
  assert.equal(eventMatchesCategories(ev, new Set(['sport'])), true);
  assert.equal(eventMatchesCategories(ev, new Set(['kultur'])), false);
  assert.equal(eventMatchesCategories({}, new Set(['kiez'])), true);
});

test('picking in the form: at most two, the first stays the main one, never none', () => {
  assert.equal(MAX_EVENT_CATEGORIES, 2);
  assert.deepEqual(toggleCategory(['kiez'], 'sport'), ['kiez', 'sport']);
  // a third pick replaces the second
  assert.deepEqual(toggleCategory(['kiez', 'sport'], 'kinder'), ['kiez', 'kinder']);
  // tapping a chosen one removes it; the other becomes the main one
  assert.deepEqual(toggleCategory(['kiez', 'sport'], 'kiez'), ['sport']);
  assert.deepEqual(toggleCategory(['kiez', 'sport'], 'sport'), ['kiez']);
  // the last one cannot be removed
  assert.deepEqual(toggleCategory(['kiez'], 'kiez'), ['kiez']);
});

test('the server keeps a second category only when it is a real, different one', () => {
  assert.equal(normalizeSecondCategory('sport', 'kinder'), 'kinder');
  assert.equal(normalizeSecondCategory('sport', 'sport'), null);
  assert.equal(normalizeSecondCategory('sport', null), null);
  assert.equal(normalizeSecondCategory('sport', undefined), null);
  assert.equal(normalizeSecondCategory('sport', 'nonsense'), null);
});

test('the fill of one category is its colour, of two a diagonal cut', () => {
  assert.equal(splitFill(['sport']), CATEGORIES.sport.color);
  const two = splitFill(['sport', 'kinder']);
  assert.match(two, /^linear-gradient\(115deg, /);
  assert.ok(two.includes(`${CATEGORIES.sport.color} 0 50%`));
  assert.ok(two.includes(`${CATEGORIES.kinder.color} 50% 100%`));
  // a wedge at the end keeps the main colour under the text
  const wedge = splitFill(['sport', 'kinder'], { wedgePx: 22 });
  assert.ok(wedge.includes('calc(100% - 22px)'));
  assert.ok(wedge.indexOf(CATEGORIES.sport.color) < wedge.indexOf(CATEGORIES.kinder.color));
});

test('the last day of a multi-day pill is the second colour, cut in from the main one', () => {
  const lead = splitFill(['sport', 'kinder'], { leadPx: 10 });
  assert.equal(lead, `linear-gradient(115deg, ${CATEGORIES.sport.color} 0 10px, ${CATEGORIES.kinder.color} 10px 100%)`);
  // one category stays one colour whatever the option
  assert.equal(splitFill(['sport'], { leadPx: 10 }), CATEGORIES.sport.color);
});
