import { z } from 'zod';
import {
  LISTING_TYPES,
  ITEM_CATEGORY_KEYS,
  SERVICE_CATEGORY_KEYS,
  ALL_CATEGORY_KEYS,
  PRICE_UNITS,
  checkListingShape,
  shapeIssueField,
} from '../lib/marketplace/kinds';

// A1: add 'gift' listing type
const ListingTypeSchema = z.enum(LISTING_TYPES);

const PriceUnitSchema = z.enum(PRICE_UNITS);

// A2: New write-path category enum (9 German keys)
// Legacy keys documented below for archaeology — NOT validated, DB accepts on read (passthrough).
// Legacy: 'furniture', 'electronics', 'clothing', 'books', 'comics', 'toys', 'handmade', 'home-garden', 'sports', 'other'
// One-time backfill: scripts/migrate-legacy-categories.ts mapped all legacy rows to the keys below.
// Taxonomy expanded 9 → 13 keys: added 'garten' (split from werkzeug's "& Garten"), 'spielzeug'
// (split from kind/Kinder), 'handgemacht' (was sonstiges-bound), 'sport' (was sonstiges-bound).
// 'kind' renamed → 'kinder'.
export const KioskCategorySchema = z.enum(ITEM_CATEGORY_KEYS);
export const ServiceCategorySchema = z.enum(SERVICE_CATEGORY_KEYS);
// Which key fits which kind is checked by checkListingShape(), not here.
export const AnyCategorySchema = z.enum(ALL_CATEGORY_KEYS);

// i3: Condition — English keys, 5 values, unchanged
const ListingConditionSchema = z.enum([
  'like-new',
  'excellent',
  'very-good',
  'good',
  'fair'
]);

// A7: 'reserved' was already present — kept as-is
const ListingStatusSchema = z.enum([
  'draft',
  'available',
  'reserved',
  'sold',
  'exchanged'
]);

// A3: delivery enum
const DeliverySchema = z.enum(['abholung', 'versand', 'abholungVersand']);

// A4: specs — 5 German free-text fields, no 'condition' (flat top-level enum)
const SpecsSchema = z.object({
  masse:    z.string().max(80).optional(),
  material: z.string().max(80).optional(),
  baujahr:  z.string().max(20).optional(), // string, not number — allows "ca. 1970", "60er"
  farbe:    z.string().max(40).optional(),
  gewicht:  z.string().max(40).optional(),
}).optional();

export const ListingCreateSchema = z.object({
  title: z
    .string()
    .min(5, 'Title must be at least 5 characters')
    .max(100, 'Title must be less than 100 characters')
    .trim(),
  description: z.string().max(2000),
  // Plain text version for validation and search
  descriptionPlainText: z
    .string()
    .min(20, 'Description must be at least 20 characters')
    .max(2000, 'Description must be less than 2000 characters')
    .trim(),
  listingType: ListingTypeSchema.optional().default('sell'),
  exchangeFor: z.string().max(150, 'Exchange request must be less than 150 characters').optional(),
  category: AnyCategorySchema,
  // A4 + Task 4.1 OptionalDetails — condition lives in the "Details (optional)"
  // section of compose. Keep it top-level (not nested under specs) but optional.
  condition: ListingConditionSchema.optional(),
  // Optional at the base: exchange/gift listings carry no price and the
  // compose form sends none (MarketComposeInner passes undefined). The
  // superRefine below enforces that 'sell' listings DO have a price — making
  // this required here rejected every exchange/gift publish with
  // `price: Required` before the refine ever ran.
  price: z
    .number()
    .min(0)
    .max(100000, 'Price must be less than 100,000')
    .optional(),
  priceUnit: PriceUnitSchema.optional(),
  originalPrice: z
    .number()
    .min(0)
    .max(100000)
    .optional()
    .nullable(),
  images: z
    .array(z.string().url('Each image must be a valid URL'))
    .max(5, 'Maximum 5 images allowed')
    .default([]),
  delivery: DeliverySchema.optional(),
  specs: SpecsSchema,
}).superRefine((data, ctx) => {
  // ONE shape rule shared with the draft-publish and edit routes.
  for (const code of checkListingShape(data)) {
    const path = shapeIssueField(code);
    let message = code;
    switch (code) {
      case 'images_required':
        message = 'At least one image is required';
        break;
      case 'price_required':
        message = data.listingType === 'sell' ? 'Price must be greater than 0 for sell listings' : code;
        break;
      case 'price_not_allowed':
        message = data.listingType === 'gift'
          ? 'gift listings cannot have a price'
          : 'exchange listings cannot have a price; create separate sell + exchange listings if you want both';
        break;
    }
    ctx.addIssue({ code: 'custom', message, path: [path] });
  }
});

export const ListingUpdateSchema = z.object({
  title: z
    .string()
    .min(5, 'Title must be at least 5 characters')
    .max(100, 'Title must be less than 100 characters')
    .trim()
    .optional(),
  description: z.string().max(2000).optional(),
  // Plain text version for validation and search
  descriptionPlainText: z
    .string()
    .min(20, 'Description must be at least 20 characters')
    .max(2000, 'Description must be less than 2000 characters')
    .trim()
    .optional(),
  listingType: ListingTypeSchema.optional(),
  exchangeFor: z.string().max(150).optional().nullable(),
  category: AnyCategorySchema.optional(),
  condition: ListingConditionSchema.optional(),
  price: z
    .number()
    .min(0)
    .max(100000, 'Price must be less than 100,000')
    .optional(),
  priceUnit: PriceUnitSchema.optional().nullable(),
  originalPrice: z
    .number()
    .min(0)
    .max(100000)
    .optional()
    .nullable(),
  // The route checks the merged shape (checkListingShape), so no minimum here.
  images: z
    .array(z.string().url('Each image must be a valid URL'))
    .max(5, 'Maximum 5 images allowed')
    .optional(),
  status: ListingStatusSchema.optional(),
  delivery: DeliverySchema.optional(),
  specs: SpecsSchema,
}).superRefine((data, ctx) => {
  if (Object.keys(data).length === 0) {
    ctx.addIssue({
      code: 'custom',
      message: 'At least one field must be provided for update',
      path: [],
    });
  }
  // Only validate price constraints if both listingType and price are present in the partial update
  if (data.listingType !== undefined && data.price !== undefined) {
    if (data.listingType === 'sell' && data.price < 0.01) {
      ctx.addIssue({
        code: 'custom',
        message: 'Price must be greater than 0 for sell listings',
        path: ['price'],
      });
    }
    if (data.listingType === 'gift' && data.price > 0) {
      ctx.addIssue({
        code: 'custom',
        message: 'gift listings cannot have a price',
        path: ['price'],
      });
    }
    if (data.listingType === 'exchange' && data.price > 0) {
      ctx.addIssue({
        code: 'custom',
        message: 'exchange listings cannot have a price; create separate sell + exchange listings if you want both',
        path: ['price'],
      });
    }
  }
});

// Relaxed schema for saving drafts — only title required
export const ListingDraftSchema = z.object({
  title: z
    .string()
    .min(1, 'Title is required to save a draft')
    .max(100, 'Title must be less than 100 characters')
    .trim(),
  description: z.string().max(2000).optional(),
  descriptionPlainText: z
    .string()
    .max(2000, 'Description must be less than 2000 characters')
    .trim()
    .optional(),
  listingType: ListingTypeSchema.optional().default('sell'),
  exchangeFor: z.string().max(150).optional(),
  category: AnyCategorySchema.optional(),
  condition: ListingConditionSchema.optional(),
  price: z
    .number()
    .min(0)
    .max(100000)
    .optional(),
  priceUnit: PriceUnitSchema.optional(),
  originalPrice: z
    .number()
    .min(0)
    .max(100000)
    .optional()
    .nullable(),
  images: z
    .array(z.string().url('Each image must be a valid URL'))
    .max(5, 'Maximum 5 images allowed')
    .optional()
    .default([]),
  delivery: DeliverySchema.optional(),
  specs: SpecsSchema,
  draftId: z.string().optional() // For updating an existing draft
});

