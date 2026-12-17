/**
 * Server side of „edit a rejected item" (rules: resubmitRule.ts). Used by the five edit routes.
 */
import type { Db } from 'mongodb';
import type { FlaggedContent, ModeratedContentType } from '../../types';
import { createFlaggedContentRecord, type ModerationResult } from '../moderation';
import { alertModerationFlagged } from '../adminAlerts';
import { EDITED_AFTER_REJECT } from './resubmitRule';

/** Old rejected queue rows of this item are done: the profile card „Abgelehnte Inhalte" clears. The strike stays. */
export async function resolveRejectedRows(db: Db, contentType: ModeratedContentType, contentId: string): Promise<void> {
  await db.collection<FlaggedContent>('flaggedContent').updateMany(
    { contentId, contentType, reviewStatus: 'rejected' },
    { $set: { resolvedByEdit: true, resolvedByEditAt: new Date() } }
  );
}

/** What the queue row carries when the AI found the edit clean — the human still looks at it. */
function syntheticResult(): ModerationResult {
  return {
    decision: 'pending_review',
    canPublish: false,
    needsReview: true,
    isUrgent: false,
    flaggedCategories: [EDITED_AFTER_REJECT],
    scores: {},
    highestCategory: EDITED_AFTER_REJECT,
    maxScore: 0,
    userMessage: 'Your submission is under review by our moderation team.',
    adminReason: 'Edited after reject',
  };
}

/** ONE queue row per resubmission (+ the admin's Telegram ping). `aiResult` is the merged AI result, null when clean. */
export async function insertResubmissionRow(
  db: Db,
  p: {
    contentType: ModeratedContentType;
    contentId: string;
    content: { title?: string; body?: string; tags?: string[]; imageUrls?: string[] };
    author: { id: string; name?: string | null; email?: string | null };
    aiResult: ModerationResult | null;
  }
): Promise<ModerationResult> {
  const result = p.aiResult ?? syntheticResult();
  const row = createFlaggedContentRecord(
    p.contentType,
    p.content,
    { id: p.author.id, name: p.author.name || undefined, email: p.author.email || undefined },
    result
  );
  row.contentId = p.contentId;
  row.afterReject = true;
  await db.collection<FlaggedContent>('flaggedContent').insertOne(row as FlaggedContent);
  await alertModerationFlagged({
    contentType: p.contentType,
    title: p.content.title ?? '',
    authorName: p.author.name,
  });
  return result;
}
