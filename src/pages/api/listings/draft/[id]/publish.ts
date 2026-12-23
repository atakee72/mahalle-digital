import type { APIRoute } from 'astro';
import { listingModerationText } from '../../../../../lib/listingModerationText';
import { connectDB } from '../../../../../lib/mongodb';
import { checkDailyLimit, limitReachedResponse } from '../../../../../lib/limits/dailyLimit';
import { ObjectId } from 'mongodb';
import type { Listing } from '../../../../../types/listing';
import type { FlaggedContent } from '../../../../../types';
import { isValidObjectId } from '../../../../../schemas/validation.utils';
import { moderatePost, checkSpamWithGPT, checkImagesWithGPT, createFlaggedContentRecord, mergeModerationResults } from '../../../../../lib/moderation';
import { requireMemberSession } from '../../../../../lib/auth';
import { listingRowBody } from '../../../../../lib/moderation/queueRowContent';
import { checkListingShape, listingSpamContext, normaliseForKind } from '../../../../../lib/marketplace/kinds';
import { alertContentNew, alertModerationFlagged } from '../../../../../lib/adminAlerts';

export const POST: APIRoute = async ({ request, params }) => {
  try {
    // Session + live ban check (401 / 403 pre-shaped) — see requireMemberSession.
    const gate = await requireMemberSession(request);
    if (!gate.ok) return gate.response;
    const { session, userId } = gate;

    const { id } = params;

    if (!id || !isValidObjectId(id)) {
      return new Response(JSON.stringify({ error: 'Invalid draft ID' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const db = await connectDB();
    const listingsCollection = db.collection<Listing>('listings');

    // Fetch the draft
    const draft = await listingsCollection.findOne({ _id: new ObjectId(id) });

    if (!draft) {
      return new Response(JSON.stringify({ error: 'Draft not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    if (draft.sellerId.toString() !== userId) {
      return new Response(JSON.stringify({ error: 'Not authorized to publish this draft' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    if (draft.status !== 'draft') {
      return new Response(JSON.stringify({ error: 'This listing has already been published' }), {
        status: 409,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Validate draft has all required fields for publishing
    // Drop what a kind change left behind (also covers drafts saved before the fix).
    const normalised = normaliseForKind(draft);
    const unsetFields = new Set(normalised.unset);
    const shaped = { ...draft, ...normalised.set } as typeof draft;
    for (const key of unsetFields) delete (shaped as Record<string, unknown>)[key];
    const shapeIssues = checkListingShape(shaped);
    if (!draft.title || !draft.descriptionPlainText || shapeIssues.length > 0) {
      const WORDS: Record<string, string> = {
        images_required: 'at least one image',
        delivery_required: 'delivery method',
        price_required: 'price',
        price_unit_required: 'pricing (per hour, flat or by arrangement)',
        category_kind_mismatch: 'category',
      };
      const missing: string[] = [];
      if (!draft.title) missing.push('title');
      if (!draft.descriptionPlainText) missing.push('description');
      if (!draft.category) missing.push('category');
      for (const code of shapeIssues) {
        if (code === 'category_kind_mismatch' && !draft.category) continue;
        const word = WORDS[code] ?? code;
        if (!missing.includes(word)) missing.push(word);
      }

      return new Response(JSON.stringify({
        error: 'Draft is incomplete',
        message: `Please complete the following before publishing: ${missing.join(', ')}`,
        missingFields: missing
      }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Daily limit (publishing counts toward the listings bucket).
    const limit = await checkDailyLimit(db, { userId, role: session.user.role }, 'listings');
    if (!limit.allowed) return limitReachedResponse('listings', limit);

    // Admins are exempt from AI moderation (their content is auto-approved —
    // they run the review queue). Skips the OpenAI calls entirely.
    const skipModeration = session.user.role === 'admin';

    let mergedResult: ReturnType<typeof mergeModerationResults> = null;
    let moderationStatus: 'approved' | 'pending' = 'approved';
    if (!skipModeration) {
      // Run full moderation pipeline
      // Moderate both the rendered description and the plain text (cards, search).
      const contentText = listingModerationText(draft.title, draft.description, draft.descriptionPlainText);
      const [moderationResult, spamResult, imageResult] = await Promise.all([
        moderatePost(contentText, draft.images),
        checkSpamWithGPT(contentText, listingSpamContext(draft.listingType)),
        checkImagesWithGPT(draft.images)
      ]);

      moderationStatus = (moderationResult.canPublish && spamResult.canPublish && imageResult.canPublish) ? 'approved' : 'pending';
      mergedResult = mergeModerationResults(moderationResult, spamResult, imageResult);
    }

    // Update draft → published
    await listingsCollection.updateOne(
      { _id: new ObjectId(id) },
      {
        ...(unsetFields.size > 0 && {
          $unset: Object.fromEntries([...unsetFields].map((k) => [k, ''])),
        }),
        $set: {
          status: 'available',
          moderationStatus,
          ...normalised.set,
          // The listing becomes public NOW: the 21-day freshness clock and „new since
          // your last visit" both read createdAt — a draft kept for weeks must not
          // arrive already stale.
          createdAt: new Date(),
          updatedAt: new Date()
        }
      }
    );

    // Create flagged content record if any check failed
    if (mergedResult) {
      const flaggedCollection = db.collection<FlaggedContent>('flaggedContent');
      const authorInfo = {
        id: userId,
        name: session.user.name || undefined,
        email: session.user.email || undefined
      };
      const contentInfo = { title: draft.title, body: listingRowBody(draft.description, draft.descriptionPlainText), imageUrls: draft.images };
      const flaggedRecord = createFlaggedContentRecord('marketplace', contentInfo, authorInfo, mergedResult);
      flaggedRecord.contentId = id;
      await flaggedCollection.insertOne(flaggedRecord as FlaggedContent);
    }

    // Operational admin alert (never-throw, no-op without env). Admin's own
    // posts are exempt from moderation AND from self-alerting.
    if (!skipModeration) {
      if (mergedResult) {
        await alertModerationFlagged({ contentType: 'marketplace', title: draft.title, authorName: session.user.name });
      } else {
        await alertContentNew({ type: 'marketplace', title: draft.title, authorName: session.user.name, pending: moderationStatus === 'pending' });
      }
    }

    return new Response(
      JSON.stringify({
        message: moderationStatus === 'pending'
          ? 'Your listing has been submitted and is under review.'
          : 'Listing published successfully!',
        moderationStatus
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Draft publish error:', error);
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
};
