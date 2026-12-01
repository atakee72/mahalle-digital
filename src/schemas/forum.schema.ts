import { z } from 'zod';

// MongoDB ObjectId validation
export const ObjectIdSchema = z.string()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid MongoDB ObjectId');

// Reusable image schema for forum posts
// width/height are OPTIONAL: /api/posts/upload returns Cloudinary's post-transform
// pixel size and the compose islands pass it through, so the detail hero can reserve
// the right box before the file arrives (no layout shift). Posts written before
// 2026-09-25 have no dimensions — the hero falls back to a reserved 3:2 box.
const PostImageSchema = z.array(z.object({
  // Cloudinary only: /api/posts/upload stores there, and the server later fetches this URL for image moderation (SSRF).
  url: z.string().url().startsWith('https://res.cloudinary.com/'),
  publicId: z.string(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional()
})).max(5, 'Maximum 5 images allowed').default([]);

// Base Forum Post Schema (shared fields)
const BasePostSchema = z.object({
  title: z.string()
    .min(5, 'Title must be at least 5 characters')
    .max(200, 'Title must be less than 200 characters')
    .trim(),
  body: z.string()
    .min(10, 'Content must be at least 10 characters')
    .max(5000, 'Content must be less than 5000 characters')
    .trim(),
  tags: z.array(z.string().max(30))
    .max(5, 'Maximum 5 tags allowed')
    .default([]),
  images: PostImageSchema
});

// Topic Schema
export const TopicCreateSchema = BasePostSchema.extend({
  type: z.literal('topic').optional()
});

// Announcement Schema
export const AnnouncementCreateSchema = z.object({
  title: z.string()
    .min(5, 'Title must be at least 5 characters')
    .max(200, 'Title must be less than 200 characters')
    .trim(),
  body: z.string()
    .min(10, 'Content must be at least 10 characters')
    .max(5000, 'Content must be less than 5000 characters')
    .trim(),
  tags: z.array(z.string().max(30))
    .max(5, 'Maximum 5 tags allowed')
    .default([]),
  images: PostImageSchema,
  type: z.literal('announcement').optional()
});

export const AnnouncementUpdateSchema = AnnouncementCreateSchema.partial().refine(
  data => Object.keys(data).length > 0,
  { message: 'At least one field must be provided for update' }
);

// Admin-only PATCH schema — extends the community update with an
// optional `pinnedUntil` field. Accepts ISO datetime string (re-pin /
// extend) or null (unpin). When a string is supplied it must parse to a
// future date; past or invalid dates are rejected. The community
// `/api/announcements/edit/[id]` endpoint uses AnnouncementUpdateSchema
// (above) which excludes pinnedUntil — only admin endpoints may touch
// the pinned-until clock.
export const AdminAnnouncementUpdateSchema = AnnouncementCreateSchema.partial()
  .extend({
    pinnedUntil: z
      .union([
        z
          .string()
          .datetime()
          .refine((v) => new Date(v).getTime() > Date.now(), {
            message: 'pinnedUntil must be a future date'
          }),
        z.null()
      ])
      .optional()
  })
  .refine(data => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update'
  });

// Recommendation Schema
export const RecommendationCreateSchema = z.object({
  title: z.string()
    .min(5, 'Title must be at least 5 characters')
    .max(200, 'Title must be less than 200 characters')
    .trim(),
  body: z.string()
    .min(10, 'Content must be at least 10 characters')
    .max(5000, 'Content must be less than 5000 characters')
    .trim(),
  category: z.enum([
    'restaurant',
    'shop',
    'service',
    'event',
    'place',
    'activity',
    'other'
  ]).optional().default('other'),
  tags: z.array(z.string().max(30))
    .max(5, 'Maximum 5 tags allowed')
    .default([]),
  images: PostImageSchema,
  type: z.literal('recommendation').optional()
});

export const RecommendationUpdateSchema = RecommendationCreateSchema.partial().refine(
  data => Object.keys(data).length > 0,
  { message: 'At least one field must be provided for update' }
);

// Kind change (= cross-collection move, POST /api/posts/move/[id]).
const PostCollectionSchema = z.enum(['topics', 'announcements', 'recommendations']);
export const PostMoveSchema = z.object({
  from: PostCollectionSchema,
  to: PostCollectionSchema
});

// Event Schema (Calendar) — nine categories since 2026-12-01 (keep this list
// equal to CATEGORY_ORDER in lib/calendar/categories.ts; a test pins it). Capacity + allDay
// are optional in v1; recurring/visibility/isOfficial deferred to v1.1+.
export const EVENT_CATEGORY_VALUES = [
  'kiez',
  'oeffentlich',
  'markt',
  'kultur',
  'sport',
  'sonstiges',
  'kinder',
  'natur',
  'lernen'
] as const;

const EventBaseSchema = z.object({
  title: z.string()
    .min(5, 'Title must be at least 5 characters')
    .max(200, 'Title must be less than 200 characters')
    .trim(),
  body: z.string()
    .min(10, 'Description must be at least 10 characters')
    .max(5000, 'Description must be less than 5000 characters')
    .trim(),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  location: z.string().max(200).optional(),
  category: z.enum(EVENT_CATEGORY_VALUES).optional().default('kiez'),
  // Optional second category (2026-12-01). null = remove it on an edit. The
  // routes drop a value equal to the main category (normalizeSecondCategory).
  category2: z.enum(EVENT_CATEGORY_VALUES).nullish(),
  capacity: z.number().int().min(1).max(10000).nullish(),
  allDay: z.boolean().optional().default(false),
  visibility: z.enum(['public', 'private']).optional().default('public'),
  // `isOfficial` is server-controlled (admin-create only); user POSTs are
  // ignored even if present. Same pattern as announcements.
  isOfficial: z.boolean().optional(),
  tags: z.array(z.string().max(30))
    .max(5, 'Maximum 5 tags allowed')
    .default([]),
  type: z.literal('event').optional()
});

export const EventCreateSchema = EventBaseSchema.refine(
  data => data.endDate >= data.startDate,
  { message: 'End date must be after or equal to start date', path: ['endDate'] }
);

export const EventUpdateSchema = EventBaseSchema.partial().refine(
  data => {
    // Check if at least one field is provided
    if (Object.keys(data).length === 0) return false;
    // If both dates are provided, validate that endDate >= startDate
    if (data.startDate && data.endDate) {
      return data.endDate >= data.startDate;
    }
    return true;
  },
  { message: 'At least one field must be provided for update' }
);

// Forum draft (server-side, several per member — 2026-09-21). Same UPPER limits
// as publishing, no lower limits: a draft may be unfinished. Emptiness is checked
// by draftIsEmpty() in the endpoint, not here.
export const PostDraftSaveSchema = z.object({
  id: ObjectIdSchema.optional(),
  kind: z.enum(['discussion', 'recommendation', 'announcement']),
  title: z.string().max(200, 'Title must be less than 200 characters').trim().default(''),
  body: z.string().max(5000, 'Content must be less than 5000 characters').trim().default(''),
  tags: z.array(z.string().max(30)).max(5, 'Maximum 5 tags allowed').default([]),
  // Stricter than PostImageSchema: a draft's images can be DESTROYED later, so
  // they must be our own uploads (folder of /api/posts/upload, url ↔ publicId).
  images: z.array(z.object({
    url: z.string().url().startsWith('https://res.cloudinary.com/'),
    publicId: z.string().startsWith('mahalle/posts/').max(200),
    width: z.number().int().positive().optional(),
    height: z.number().int().positive().optional()
  }).refine((img) => img.url.includes(img.publicId), { message: 'image url and publicId do not belong together' }))
    .max(5, 'Maximum 5 images allowed').default([])
});
