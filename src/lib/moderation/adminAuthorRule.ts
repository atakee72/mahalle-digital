/**
 * A reject on an admin account's reported content only CLOSES the report:
 * the content stays published, no strike, no „rejected" record. Pure rule —
 * no server imports (the queue islands import this file's types too).
 */
export type ReviewActionName = 'approve' | 'reject' | 'approve_with_warning';

export function effectiveReviewAction(
  action: ReviewActionName,
  authorRole: string | null | undefined
): { action: ReviewActionName; closedOnly: boolean } {
  if (action === 'reject' && authorRole === 'admin') {
    return { action: 'approve', closedOnly: true };
  }
  return { action, closedOnly: false };
}
