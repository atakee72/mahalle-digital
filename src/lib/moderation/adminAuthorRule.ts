/**
 * A reject on an admin account's content is QUIET: the content is hidden exactly like a member's
 * rejected item (`moderationStatus: 'rejected'`), the report is closed, but no strike, no
 * „Abgelehnte Inhalte" card on the admin's profile and no moderation bell line follow.
 * The action is never rewritten; `quiet` only tells the caller to mark the queue row.
 * Pure rule — no server imports (the queue islands import this file's types too).
 * (The first version of 2026-12-17 turned such a reject into an approval and kept the content
 * online; that was a misreading of the owner's rule.)
 */
export type ReviewActionName = 'approve' | 'reject' | 'approve_with_warning';

export function effectiveReviewAction(
  action: ReviewActionName,
  authorRole: string | null | undefined
): { action: ReviewActionName; quiet: boolean } {
  return { action, quiet: action === 'reject' && authorRole === 'admin' };
}
