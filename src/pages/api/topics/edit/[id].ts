import type { APIRoute } from 'astro';
import { connectDB } from '../../../../lib/mongodb';
import { resolveMentions, notifyMentions, applyBroadcast, notifyAdminHint } from '../../../../lib/mentions/mentionsStore';
import { moderationTarget } from '../../../../lib/notifications';
import { invalidateKiezKontext } from '../../../../lib/kiez/kontext';
import { ObjectId } from 'mongodb';
import type { Topic, EditHistory, FlaggedContent } from '../../../../types';
import { TopicCreateSchema } from '../../../../schemas/forum.schema';
import { parseRequestBody } from '../../../../schemas/validation.utils';
import { isOwner } from '../../../../utils/authHelpers';
import { moderateText, checkSpamWithGPT, checkImagesWithGPT, createFlaggedContentRecord, mergeModerationResults } from '../../../../lib/moderation';
import { requireMemberSession } from '../../../../lib/auth';
import { alertModerationFlagged } from '../../../../lib/adminAlerts';
import { shapePostForViewer } from '../../../../lib/forum/commentLike';
import { resubmitOutcome, postChanged } from '../../../../lib/moderation/resubmitRule';
import { rowImageUrls } from '../../../../lib/moderation/queueRowContent';
import { resolveRejectedRows, insertResubmissionRow, readStatusFilter, EDIT_CONFLICT_BODY, closeStalePendingRows } from '../../../../lib/moderation/resubmitStore';

export const PUT: APIRoute = async ({ request, params }) => {
  try {
    // Session + live ban check (401 / 403 pre-shaped) — see requireMemberSession.
    const gate = await requireMemberSession(request);
    if (!gate.ok) return gate.response;
    const { session, userId } = gate;
    const topicId = params.id;

    if (!topicId || !ObjectId.isValid(topicId)) {
      return new Response(JSON.stringify({ error: 'Invalid topic ID' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Validate request body with Zod
    const validation = await parseRequestBody(request, TopicCreateSchema);

    if (!validation.success) {
      return validation.response;
    }

    const { title, body, tags, images } = validation.data;

    // „@alle" Admin-Hinweis (2026-09-22): admin-only broadcast. TopicCreateSchema
    // requires `body`, so it is always a string here (unlike the announcement/
    // recommendation edit routes, which use a `.partial()` schema).
    const isAdmin = session.user.role === 'admin';
    const { body: cleanBody, broadcast: newBroadcast } = applyBroadcast(body, isAdmin);

    // Connect to database
    const db = await connectDB();
    const topicsCollection = db.collection<Topic>('topics');

    // Find the existing topic
    const existingTopic = await topicsCollection.findOne({ _id: new ObjectId(topicId) });

    if (!existingTopic) {
      return new Response(JSON.stringify({ error: 'Topic not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Check if user is the author
    if (!isOwner(existingTopic.author, userId)) {
      return new Response(JSON.stringify({ error: 'You can only edit your own topics' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Block edits while the post is under moderation (AI-flagged
    // pending OR community-reported pending OR rejected) and on
    // approved-with-warning posts. Mirrors the comment-edit gate at
    // /api/comments/edit/[commentId].ts:71-76. Reason: in-review
    // content shouldn't be silently rewritten while moderators are
    // looking at the original, and warning-labelled content shouldn't
    // bypass its label via an edit. Author can delete + recreate if
    // they want to amend.
    // A REJECTED item (no warning label) may be edited since 2026-12-17: the member's edit goes
    // back to the queue, the admin's republishes it (src/lib/moderation/resubmitRule.ts).
    const outcome = resubmitOutcome({
      moderationStatus: existingTopic.moderationStatus,
      hasWarningLabel: existingTopic.hasWarningLabel,
      isAdmin,
      changed: postChanged(existingTopic, { title, body: cleanBody, tags, images })
    });
    if (outcome === 'blocked') {
      return new Response(JSON.stringify({ error: 'edit_blocked_by_moderation' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    if (outcome === 'unchanged') {
      return new Response(JSON.stringify({ error: 'resubmit_unchanged' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Admins are exempt from AI moderation (their content is auto-approved —
    // they run the review queue). Skips the OpenAI calls entirely.
    const skipModeration = session.user.role === 'admin';

    let mergedModerationResult: ReturnType<typeof mergeModerationResults> = null;
    if (!skipModeration) {
      // Run content moderation on edited content (FAIL-SAFE: queues for review on any error).
      // Mirrors the create-path checks: moderateText + checkSpamWithGPT + tag moderation + image moderation.
      const contentText = `${title}\n\n${cleanBody}`;
      const moderationChecks: Promise<any>[] = [
        moderateText(contentText),
        checkSpamWithGPT(contentText, 'neighborhood community forum post')
      ];
      if (tags?.length) {
        moderationChecks.push(moderateText(tags.join(' ')));
      }
      if (images?.length) {
        moderationChecks.push(checkImagesWithGPT(images.map(img => img.url)));
      }

      const [mainModerationResult, spamResult, tagsModerationResult, imageModerationResult] = await Promise.all(moderationChecks);

      // Merge all moderation results
      const resultsToMerge = [mainModerationResult, spamResult];
      if (tagsModerationResult) resultsToMerge.push(tagsModerationResult);
      if (imageModerationResult) resultsToMerge.push(imageModerationResult);
      mergedModerationResult = mergeModerationResults(...resultsToMerge);
    }

    // Determine new moderation status
    const newModerationStatus = outcome === 'resubmit'
      ? 'pending'
      : outcome === 'republish'
        ? 'approved'
        : mergedModerationResult
          ? 'pending'
          : existingTopic.moderationStatus || 'approved';

    // Create edit history entry
    const editHistoryEntry: EditHistory = {
      originalTitle: existingTopic.title,
      originalBody: existingTopic.body,
      editedAt: new Date(),
      editedBy: userId
    };

    // Build update data
    const updateData: Record<string, any> = {
      title,
      body: cleanBody,
      tags: tags || [],
      images: images || [],
      isEdited: true,
      lastEditedAt: new Date(),
      updatedAt: new Date(),
      moderationStatus: newModerationStatus,
      // „@handle" mentions are re-resolved on every save (src/lib/mentions).
      mentions: await resolveMentions(db, cleanBody)
    };

    // Clear rejection reason if going back to pending (new review needed)
    if (newModerationStatus === 'pending' || outcome === 'republish') {
      updateData.rejectionReason = null;
    }

    if (newBroadcast) {
      updateData.broadcast = {
        ...newBroadcast,
        notifiedAt: existingTopic.broadcast?.notifiedAt,
        recipients: existingTopic.broadcast?.recipients,
      };
    }
    const unsetFields: Record<string, ''> = {};
    if (newBroadcast === null && existingTopic.broadcast) {
      unsetFields.broadcast = '';
    }

    // Update the topic with edit history
    // The status that was READ is part of the filter: the AI check took seconds and an admin's review
    // (or a second edit) may have changed the item meanwhile -> 409, nothing else is written.
    const updateResult = await topicsCollection.findOneAndUpdate(
      { _id: new ObjectId(topicId), ...readStatusFilter(existingTopic.moderationStatus) },
      {
        $set: updateData,
        $push: {
          editHistory: editHistoryEntry
        },
        ...(Object.keys(unsetFields).length ? { $unset: unsetFields } : {})
      },
      { returnDocument: 'after' }
    );

    if (!updateResult) {
      return new Response(EDIT_CONFLICT_BODY, {
        status: 409,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // A member's edit of a rejected item: ONE queue row whatever the AI said; the old rejected rows are done.
    let resubmitResult: ReturnType<typeof mergeModerationResults> = null;
    if (outcome === 'resubmit') {
      try {
        resubmitResult = await insertResubmissionRow(db, {
          contentType: 'topic',
          contentId: topicId,
          content: { title, body: cleanBody, tags, imageUrls: rowImageUrls(images) },
          author: { id: userId, name: session.user.name, email: session.user.email },
          aiResult: mergedModerationResult
        });
      } catch (err) {
        // no queue row = nobody could ever release it: put the item back to rejected, then answer 500
        await topicsCollection.updateOne(
          { _id: new ObjectId(topicId) },
          { $set: { moderationStatus: 'rejected', rejectionReason: (existingTopic as any).rejectionReason ?? null } as any }
        );
        throw err;
      }
    }
    if (outcome === 'republish') {
      await closeStalePendingRows(db, 'topic', topicId);
    }
    if (outcome === 'resubmit' || outcome === 'republish') {
      await resolveRejectedRows(db, 'topic', topicId);
    }

    // If content was flagged during edit, create a new flagged content record
    if (mergedModerationResult && outcome !== 'resubmit') {
      const flaggedCollection = db.collection<FlaggedContent>('flaggedContent');
      const flaggedRecord = createFlaggedContentRecord(
        'topic',
        { title, body: cleanBody, tags, imageUrls: rowImageUrls(images) },
        {
          id: userId,
          name: session.user.name || undefined,
          email: session.user.email || undefined
        },
        mergedModerationResult
      );
      flaggedRecord.contentId = topicId;
      await flaggedCollection.insertOne(flaggedRecord as FlaggedContent);
      await alertModerationFlagged({ contentType: 'topic', title, authorName: session.user.name });
    }

    // Newly added mentions notify only while the topic is public; an edit that
    // fell back to pending is picked up on approval. Idempotent, never throws.
    if (newModerationStatus === 'approved') {
      await notifyMentions(db, {
        actorId: userId, mentions: updateData.mentions, sourceId: String(topicId), kind: 'post',
        target: moderationTarget('topic', String(topicId), title),
      });
      if (newBroadcast && !existingTopic.broadcast?.notifiedAt) {
        const n = await notifyAdminHint(db, {
          actorId: userId, sourceId: String(topicId), kind: 'post',
          target: moderationTarget('topic', String(topicId), title),
          excludedHandles: newBroadcast.excludedHandles,
        });
        await topicsCollection.updateOne(
          { _id: new ObjectId(topicId) },
          { $set: { 'broadcast.notifiedAt': new Date(), 'broadcast.recipients': n } }
        );
      }
    }

    // Invalidate Kiez-Daten Anwohner-Kontext cache in case the topic title changed
    await invalidateKiezKontext();

    // Construct author object from session
    const author = {
      _id: userId,
      name: session.user.name,
      email: session.user.email,
      image: session.user.image,
      roleBadge: 'resident'
    };

    const updatedTopic = {
      ...shapePostForViewer(updateResult as any, userId),
      author
    };

    // Return appropriate response based on moderation result
    const heldResult = resubmitResult ?? mergedModerationResult;
    if (heldResult) {
      return new Response(
        JSON.stringify({
          topic: updatedTopic,
          message: heldResult.userMessage,
          moderationStatus: 'pending'
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        }
      );
    }

    return new Response(
      JSON.stringify({
        topic: updatedTopic,
        message: 'Topic updated successfully'
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      }
    );
  } catch (error) {
    console.error('Topic update error:', error);
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
};