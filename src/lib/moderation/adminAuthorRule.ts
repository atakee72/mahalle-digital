/**
 * A reject on an admin account's reported content only CLOSES the report:
 * the content stays published, no strike, no „rejected" record. Pure rule —
 * no server imports (the queue islands import this file's types too).
 */
export type ReviewActionName = 'approve' | 'reject' | 'approve_with_warning';

export function effectiveReviewAction(
  action: ReviewActionName,
  authorRole: string | null | undefined,
  source: string | null | undefined
): { action: ReviewActionName; closedOnly: boolean } {
  // Only for a member REPORT: that content was already public. (An admin's content never reaches
  // the AI queue today; if it ever did, a reject there must stay a reject — it was never published.)
  if (action === 'reject' && authorRole === 'admin' && source === 'user_report') {
    return { action: 'approve', closedOnly: true };
  }
  return { action, closedOnly: false };
}
