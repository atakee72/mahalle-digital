<script lang="ts">
  /**
   * Novel §04 (Forum-CTA) + §05 (Druckbogen trigger) — article footer.
   * Row 1: rubric chips (reused BlRubrikChip atom, each linking to its tag
   * page) + teilen (Web Share API with clipboard fallback) + Druckbogen
   * (window.print(), the actual print CSS lands in Task 6).
   * Row 2: the Forum-CTA card — the ONLY wine on the entire page. Nothing
   * auto-posts: the CTA link only pre-fills /topics/create via query params.
   * Transcribed from
   * design/handoffs/design_handoff_blog/jsx/kiosk-blog-article.jsx `BlogArticleFooter`.
   */
  import { t } from '../../../lib/kiosk-i18n';
  import { showError, showToast } from '../../../utils/toast';
  import BlRubrikChip from './BlRubrikChip.svelte';
  import type { BeilagePost } from '../../../lib/blog/beilage';
  import type { BlogLikeView } from '../../../lib/blog/blogLike';

  let { post, like }: { post: BeilagePost; like?: BlogLikeView } = $props();

  // „Gern gelesen" (2026-12-11; rules in src/lib/blog/blogLike.ts). NO number for members —
  // the count is printed for the article's author and an admin session alone. After the press
  // the label reads „Danke!" for two seconds, then settles as „Gern gelesen ✓" (filled rust, the
  // blog's accent). A second press takes the mark back. A visitor's button is a link to the
  // login; on the read-only demo the button only plays and saves nothing; the author of the
  // article has no button, only the number.
  let liked = $state(like?.likedByMe ?? false);
  let adminCount = $state(like?.count ?? null);
  let thanks = $state(false);
  let busy = $state(false);
  let thanksTimer: ReturnType<typeof setTimeout> | undefined;
  const pill = 'font-size: 11px; padding: 7px 14px; border: 1.5px solid var(--k-ink); border-radius: var(--k-radius-pill); min-height: 44px;';
  const loginHref = $derived(`/login?redirect=${encodeURIComponent(`/blog/${post.id}`)}`);

  async function toggleLike() {
    if (busy) return;
    busy = true;
    const next = !liked;
    const before = { liked, adminCount };
    liked = next;
    if (adminCount !== null) adminCount = Math.max(0, adminCount + (next ? 1 : -1));
    clearTimeout(thanksTimer);
    thanks = next;
    if (next) thanksTimer = setTimeout(() => (thanks = false), 2000);
    if (like?.button === 'demo') { busy = false; return; } // read-only demo: plays, saves nothing
    try {
      const res = await fetch('/api/blog/like', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: post.id, action: next ? 'like' : 'unlike' }),
      });
      if (!res.ok) throw new Error(String(res.status));
    } catch {
      clearTimeout(thanksTimer);
      thanks = false;
      liked = before.liked;
      adminCount = before.adminCount;
      showError($t['blog.foot.liked.error']);
    } finally {
      busy = false;
    }
  }

  async function share() {
    const url = window.location.origin + window.location.pathname;
    if (navigator.share) {
      try {
        await navigator.share({ title: post.title, url });
      } catch {
        /* user cancelled */
      }
    } else {
      await navigator.clipboard.writeText(url);
      showToast($t['blog.foot.share.copied'], { type: 'success' });
    }
  }

  const discussHref = $derived(
    `/topics/create?prefill_title=${encodeURIComponent($t['blog.foot.discuss.prefix'] + post.title)}` +
    `&prefill_body=${encodeURIComponent(typeof window !== 'undefined' ? window.location.origin + window.location.pathname : `/blog/${post.id}`)}`
  );
</script>

<div style="margin-top: 28px; border-top: 2px solid var(--k-ink); padding-top: 16px;">
  <div class="flex items-center flex-wrap" style="gap: 8px;">
    <span class="font-dmmono" style="font-size: 10px; letter-spacing: 0.14em; color: var(--k-ink-mute);">{$t['blog.rubrics']}</span>
    {#each post.tags as tag (tag)}
      <BlRubrikChip {tag} small href={`/blog/tag/${tag}`} />
    {/each}
    <div class="flex-1"></div>
    {#if like?.button === 'toggle' || like?.button === 'demo'}
      <button
        type="button"
        data-blog-like
        aria-pressed={liked}
        onclick={toggleLike}
        class="font-dmmono"
        style="{pill} cursor: pointer; background: {liked ? 'var(--k-rust)' : 'none'}; color: {liked ? 'var(--k-paper)' : 'inherit'};"
      ><span aria-live="polite">{thanks ? $t['blog.foot.liked.thanks'] : liked ? $t['blog.foot.liked.done'] : $t['blog.foot.liked.cta']}</span>{#if adminCount !== null}<span data-blog-like-count title={$t['blog.foot.liked.adminNote']} style="margin-left: 0.6em; opacity: 0.7;">· {adminCount}</span>{/if}</button>
    {:else if like?.button === 'login'}
      <a
        href={loginHref}
        data-blog-like
        class="font-dmmono inline-flex items-center"
        style="{pill} color: inherit; text-decoration: none;"
      >{$t['blog.foot.liked.cta']}</a>
    {:else if like?.button === 'none' && adminCount !== null}
      <span
        data-blog-like-own
        title={$t['blog.foot.liked.adminNote']}
        class="font-dmmono inline-flex items-center"
        style="{pill} border-style: dashed; color: var(--k-ink-mute);"
      >{$t['blog.foot.liked.cta']}<span data-blog-like-count style="margin-left: 0.6em;">· {adminCount}</span></span>
    {/if}
    <button
      type="button"
      onclick={share}
      class="font-dmmono"
      style="font-size: 11px; padding: 7px 14px; border: 1.5px solid var(--k-ink); border-radius: var(--k-radius-pill); min-height: 44px; background: none; cursor: pointer;"
    >{$t['blog.foot.share']}</button>
    <button
      type="button"
      title={$t['blog.foot.print.note']}
      onclick={() => window.print()}
      class="font-dmmono"
      style="font-size: 11px; padding: 7px 14px; border: 1.5px solid var(--k-ink); border-radius: var(--k-radius-pill); min-height: 44px; background: none; cursor: pointer;"
    >{$t['blog.foot.print']}</button>
  </div>

  <!-- NOVEL §04 · Forum-CTA — the ONLY wine on this page -->
  <div
    class="flex items-center flex-wrap"
    style="
      margin-top: 16px;
      border: 2px solid var(--k-ink);
      border-radius: var(--k-radius-lg);
      background: var(--k-paper-warm);
      box-shadow: 3px 3px 0 var(--k-ink);
      padding: 16px 20px;
      gap: 18px;
    "
  >
    <div style="flex: 1; min-width: 200px;">
      <div style="font-size: 16.5px; font-weight: 800; letter-spacing: -0.015em;">
        {$t['blog.foot.discuss.pre']}<i class="font-instrument italic font-normal" style="color: var(--k-wine);">{$t['blog.foot.discuss.it']}</i>{$t['blog.foot.discuss.post']}
      </div>
      <div class="font-dmmono" style="font-size: 9.5px; line-height: 1.5; color: var(--k-ink-mute); margin-top: 4px;">{$t['blog.foot.discuss.note']}</div>
    </div>
    <a
      href={discussHref}
      class="font-bricolage inline-flex items-center"
      style="
        min-height: 44px;
        padding: 10px 20px;
        background: var(--k-wine);
        color: var(--k-paper);
        border: 1.5px solid var(--k-ink);
        border-radius: var(--k-radius-pill);
        font-size: 14px;
        font-weight: 700;
        box-shadow: 2px 2px 0 var(--k-ink);
        white-space: nowrap;
        text-decoration: none;
      "
    >{$t['blog.foot.discuss']} →</a>
  </div>
</div>
