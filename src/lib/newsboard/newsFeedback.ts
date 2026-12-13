// Pure rules for member feedback on machine-fetched news articles.
// Dependency-pure: imported by the Svelte island AND the API route.

export const NEWS_FEEDBACK_REASONS = ['not_kiez', 'same_story', 'bad_summary'] as const;
export type NewsFeedbackReason = (typeof NEWS_FEEDBACK_REASONS)[number];

export const NEWS_FEEDBACK_NOTE_MAX = 300;

export const NEWS_FEEDBACK_LABEL_DE: Record<NewsFeedbackReason, string> = {
  not_kiez: 'Nicht aus dem Kiez',
  same_story: 'Dieselbe Geschichte doppelt',
  bad_summary: 'Zusammenfassung stimmt nicht',
};

export type ParsedNewsFeedback =
  | { ok: true; newsId: string; reason: NewsFeedbackReason; note?: string }
  | { ok: false; error: 'invalid' };

const INVALID = { ok: false, error: 'invalid' } as const;

export function parseNewsFeedback(body: unknown): ParsedNewsFeedback {
  if (!body || typeof body !== 'object') return INVALID;
  const { newsId, reason, note } = body as Record<string, unknown>;
  if (typeof newsId !== 'string' || !/^[0-9a-fA-F]{24}$/.test(newsId)) return INVALID;
  if (typeof reason !== 'string' || !(NEWS_FEEDBACK_REASONS as readonly string[]).includes(reason)) return INVALID;
  let cleanNote: string | undefined;
  if (note !== undefined && note !== null) {
    if (typeof note !== 'string') return INVALID;
    const trimmed = note.trim();
    if (trimmed.length > NEWS_FEEDBACK_NOTE_MAX) return INVALID;
    cleanNote = trimmed || undefined;
  }
  const out: { ok: true; newsId: string; reason: NewsFeedbackReason; note?: string } = {
    ok: true,
    newsId,
    reason: reason as NewsFeedbackReason,
  };
  if (cleanNote !== undefined) out.note = cleanNote;
  return out;
}
