import type { ObjectId } from 'mongodb';

export type NotificationType = 'comment' | 'moderation' | 'official' | 'market_contact' | 'mention' | 'admin_hint' | 'blog' | 'forum' | 'event_moved' | 'like';

export interface NotificationTarget {
  /** The page kind the row deep-links to (mirrors the href, not necessarily
   *  the moderated doc itself — a moderated comment links to its parent). */
  contentType: 'topic' | 'announcement' | 'recommendation' | 'event' | 'listing' | 'news' | 'forum' | 'blog';
  contentId: string;
  title: string; // snapshot at event time
  href: string;
}

export interface NotificationMeta {
  outcome?: 'approved' | 'warned' | 'rejected' | 'reported';
  /** Strike NUMBER after this rejection (CD copy: „{n}. Verwarnung") — set on rejections only. */
  strikeCount?: number;
  /** What was moderated ('topic' | 'comment' | …) — target.contentType can't carry this
   *  for comments (it points at the PARENT page the row links to). Drives the
   *  „Beitrag" vs „Kommentar" copy variants. */
  contentKind?: string; // like rows: 'comment' | 'topic' | 'announcement' | 'recommendation'
  /** mention/admin_hint: id of the post/comment that CONTAINS the mention — the idempotency
   *  key; comment („replied") rows since 2026-09-30: the comment's own id. Either way the key
   *  a delete purges by (target.contentId is the PARENT page for comments, so it cannot serve). */
  sourceId?: string;
  /** blog + forum digest: how many posts this one notification stands for (set only when > 1). */
  count?: number;
  /** event_moved: what the author changed, and the event's NEW time and place — the row and the
   *  push text are built from these (see src/lib/calendar/eventMove.ts), nothing rendered is stored. */
  change?: 'date' | 'place' | 'both';
  startISO?: string;
  endISO?: string;
  allDay?: boolean;
  place?: string;
}

/** DB shape — one doc per recipient per event. */
export interface NotificationDoc {
  _id?: ObjectId;
  userId: string; // recipient, user-id string (like all content refs)
  type: NotificationType;
  actorId?: string; // who triggered it — NO name stored (read-time join)
  target: NotificationTarget;
  meta?: NotificationMeta;
  createdAt: Date;
  readAt: Date | null;
  /** like rows ONLY: ids of the members who like the item. SERVER-ONLY — never returned by listNotifications(). */
  likers?: string[];
}

/** API/client shape returned by GET /api/notifications. */
export interface NotificationItem {
  id: string;
  type: NotificationType;
  actorName: string | null; // null → deleted account or no actor; client renders tombstone label
  target: NotificationTarget;
  meta?: NotificationMeta;
  createdAt: string; // ISO
  readAt: string | null; // ISO
}
