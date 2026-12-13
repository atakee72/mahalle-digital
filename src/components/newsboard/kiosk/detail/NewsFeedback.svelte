<script lang="ts">
  import { t } from '../../../../lib/kiosk-i18n';
  import { NEWS_FEEDBACK_REASONS, NEWS_FEEDBACK_NOTE_MAX, type NewsFeedbackReason } from '../../../../lib/newsboard/newsFeedback';

  let { newsId }: { newsId: string } = $props();

  let reason = $state<NewsFeedbackReason | null>(null);
  let note = $state('');
  let sending = $state(false);
  let done = $state(false);
  let errorKey = $state<'news.feedback.error' | 'news.feedback.throttled' | null>(null);

  async function send() {
    if (!reason || sending) return;
    sending = true;
    errorKey = null;
    try {
      const res = await fetch('/api/news/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newsId, reason, note: note.trim() || undefined }),
      });
      if (res.ok) done = true;
      else errorKey = res.status === 429 ? 'news.feedback.throttled' : 'news.feedback.error';
    } catch {
      errorKey = 'news.feedback.error';
    } finally {
      sending = false;
    }
  }
</script>

<div class="nfb">
  {#if done}
    <p class="nfb-thanks font-instrument italic">{$t['news.feedback.thanks']}</p>
  {:else}
    <div class="nfb-kicker font-dmmono">{$t['news.feedback.kicker']}</div>
    <div class="nfb-chips">
      {#each NEWS_FEEDBACK_REASONS as r}
        <button type="button" class="nfb-chip font-bricolage" aria-pressed={reason === r} onclick={() => (reason = r)}>
          {$t[`news.feedback.reason.${r}`]}
        </button>
      {/each}
    </div>
    {#if reason}
      <div class="nfb-row">
        <input class="nfb-input font-bricolage" type="text" maxlength={NEWS_FEEDBACK_NOTE_MAX} bind:value={note} placeholder={$t['news.feedback.note']} aria-label={$t['news.feedback.note']} />
        <button type="button" class="nfb-send font-bricolage" disabled={sending} onclick={send}>{$t['news.feedback.send']}</button>
      </div>
    {/if}
    {#if errorKey}
      <p class="nfb-error font-dmmono" role="alert">{$t[errorKey]}</p>
    {/if}
  {/if}
</div>

<style>
  .nfb { margin-top: 16px; }
  .nfb-kicker { font-size: 10px; letter-spacing: 0.12em; color: var(--k-ink-mute); margin-bottom: 8px; }
  .nfb-chips { display: flex; flex-wrap: wrap; gap: 8px; }
  .nfb-chip {
    font-size: 12px; padding: 4px 12px; cursor: pointer;
    border: 1px solid var(--k-ink); background: var(--k-paper); color: var(--k-ink);
    border-radius: var(--k-radius-pill);
  }
  .nfb-chip[aria-pressed='true'] { background: var(--k-ink); color: var(--k-paper); }
  .nfb-row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; align-items: center; }
  .nfb-input {
    flex: 1 1 220px; font-size: 13px; padding: 5px 12px; color: var(--k-ink);
    border: 1px solid var(--k-ink); background: var(--k-paper); border-radius: var(--k-radius-pill);
  }
  .nfb-send {
    font-size: 12px; font-weight: 600; padding: 5px 14px; cursor: pointer;
    border: 1px solid var(--k-ink); background: var(--k-ink); color: var(--k-paper);
    border-radius: var(--k-radius-pill);
  }
  .nfb-send:disabled { opacity: 0.6; cursor: default; }
  .nfb-error { margin: 8px 0 0; font-size: 11px; color: var(--k-ink-soft); }
  .nfb-thanks { margin: 0; font-size: 13.5px; color: var(--k-ink-soft); }
</style>
