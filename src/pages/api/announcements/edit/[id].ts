
import type { APIRoute } from 'astro';
import { connectDB } from '../../../../lib/mongodb';
import { resolveMentions, notifyMentions, applyBroadcast, notifyAdminHint } from '../../../../lib/mentions/mentionsStore';
import { moderationTarget } from '../../../../lib/notifications';
import { ObjectId } from 'mongodb';
import type { Announcement, EditHistory, FlaggedContent } from '../../../../types';
import { AnnouncementUpdateSchema } from '../../../../schemas/forum.schema';
import { parseRequestBody } from '../../../../schemas/validation.utils';
import { isOwner } from '../../../../utils/authHelpers';
import { requireMemberSession } from '../../../../lib/auth';
import { moderateText, checkSpamWithGPT, checkImagesWithGPT, createFlaggedContentRecord, mergeModerationResults } from '../../../../lib/moderation';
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
    const announcementId = params.id;

    if (!announcementId || !ObjectId.isValid(announcementId)) {
      return new Response(JSON.stringify({ error: 'Invalid announcement ID' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const validation = await parseRequestBody(request, AnnouncementUpdateSchema);

    if (!validation.success) {
      return validation.response;
    }

    const { title, body, tags, images } = validation.data;

    const db = await connectDB();
    const announcementsCollection = db.collection<Announcement>('announcements');

    const existingAnnouncement = await announcementsCollection.findOne({ _id: new ObjectId(announcementId) });

    if (!existingAnnouncement) {
      return new Response(JSON.stringify({ error: 'Announcement not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    if (!isOwner(existingAnnouncement.author, userId)) {
      return new Response(JSON.stringify({ error: 'You can only edit your own announcements' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Block edits while the announcement is under moderation
    // (pending) or carries a warning label. Mirrors the comment-edit
    // and topic-edit gates. Admin official announcements use the
    // separate /api/admin/announcements/[id] PATCH endpoint and skip
    // this gate (officials are always 'approved').
    // A REJECTED item (no warning label) may be edited since 2026-12-17: the member's edit goes
    // back to the queue, the admin's republishes it (src/lib/moderation/resubmitRule.ts).
    const isAdmin = session.user.role === 'admin';
    const bodyProvided = typeof body === 'string';
    const parsedBroadcast = bodyProvided ? applyBroadcast(body, isAdmin) : null;
    const cleanBody = parsedBroadcast ? parsedBroadcast.body : body;
    const outcome = resubmitOutcome({
      moderationStatus: existingAnnouncement.moderationStatus,
      hasWarningLabel: existingAnnouncement.hasWarningLabel,
      isAdmin,
      // an omitted title/body/images keeps the stored value, so it is no change
      changed: postChanged(existingAnnouncement, {
        title: title ?? existingAnnouncement.title,
        body: cleanBody ?? existingAnnouncement.body,
        tags,
        images
      })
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

    const editHistoryEntry: EditHistory = {
      originalTitle: existingAnnouncement.title,
      originalBody: existingAnnouncement.body || '',
      editedAt: new Date(),
      editedBy: userId
    };

    // „@alle" Admin-Hinweis (2026-09-22): admin-only broadcast. body may be
    // omitted on a title-only edit — only parse when it was actually sent.
    // undefined = body wasn't sent, don't touch broadcast; null = clear it; object = set it.
    const newBroadcast = parsedBroadcast ? parsedBroadcast.broadcast : undefined;

    // „@handle" mentions are re-resolved on every save (src/lib/mentions).
    const mentions = await resolveMentions(db, cleanBody ?? '');

    // Mirrors topics/edit since 2026-10-31 — these two edit routes ran no moderation before.
    // Admins are exempt (auto-approved); body may be omitted, then the stored one is checked.
    let mergedModerationResult: ReturnType<typeof mergeModerationResults> = null;
    if (session.user.role !== 'admin') {
      const contentText = `${title}\n\n${cleanBody ?? existingAnnouncement.body ?? ''}`;
      const moderationChecks: Promise<any>[] = [
        moderateText(contentText),
        checkSpamWithGPT(contentText, 'neighborhood community forum post')
      ];
      if (tags?.length) moderationChecks.push(moderateText(tags.join(' ')));
      if (images?.length) moderationChecks.push(checkImagesWithGPT(images.map(img => img.url)));
      const results = (await Promise.all(moderationChecks)).filter(Boolean);
      mergedModerationResult = mergeModerationResults(...results);
    }
    const newModerationStatus = outcome === 'resubmit'
      ? 'pending'
      : outcome === 'republish'
        ? 'approved'
        : mergedModerationResult ? 'pending' : existingAnnouncement.moderationStatus || 'approved';

    const setFields: Record<string, any> = {
      title,
      body: cleanBody,
      description: cleanBody,
      tags: tags || [],
      images: images || [],
      mentions,
      isEdited: true,
      lastEditedAt: new Date(),
      updatedAt: new Date(),
      moderationStatus: newModerationStatus
    };
    if (newModerationStatus === 'pending' || outcome === 'republish') setFields.rejectionReason = null;
    if (newBroadcast) {
      setFields.broadcast = {
        ...newBroadcast,
        notifiedAt: existingAnnouncement.broadcast?.notifiedAt,
        recipients: existingAnnouncement.broadcast?.recipients,
      };
    }
    const unsetFields: Record<string, ''> = {};
    if (newBroadcast === null && existingAnnouncement.broadcast) {
      unsetFields.broadcast = '';
    }

    // The status that was READ is part of the filter (AI check = seconds; an admin review may land
    // meanwhile) -> 409, nothing else is written.
    const updateResult = await announcementsCollection.findOneAndUpdate(
      { _id: new ObjectId(announcementId), ...readStatusFilter(existingAnnouncement.moderationStatus) },
      {
        $set: setFields,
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
          contentType: 'announcement',
          contentId: announcementId,
          content: { title: title ?? existingAnnouncement.title, body: cleanBody ?? existingAnnouncement.body, tags, imageUrls: rowImageUrls(images) },
          author: { id: userId, name: session.user.name, email: session.user.email },
          aiResult: mergedModerationResult
        });
      } catch (err) {
        // no queue row = nobody could ever release it: put the item back to rejected, then answer 500
        await announcementsCollection.updateOne(
          { _id: new ObjectId(announcementId) },
          { $set: { moderationStatus: 'rejected', rejectionReason: (existingAnnouncement as any).rejectionReason ?? null } as any }
        );
        throw err;
      }
    }
    if (outcome === 'republish') {
      await closeStalePendingRows(db, 'announcement', announcementId);
    }
    if (outcome === 'resubmit' || outcome === 'republish') {
      await resolveRejectedRows(db, 'announcement', announcementId);
    }

    if (mergedModerationResult && outcome !== 'resubmit') {
      const flaggedRecord = createFlaggedContentRecord(
        'announcement',
        { title, body: cleanBody ?? existingAnnouncement.body, tags, imageUrls: rowImageUrls(images) },
        { id: userId, name: session.user.name || undefined, email: session.user.email || undefined },
        mergedModerationResult
      );
      flaggedRecord.contentId = announcementId;
      await db.collection<FlaggedContent>('flaggedContent').insertOne(flaggedRecord as FlaggedContent);
      await alertModerationFlagged({ contentType: 'announcement', title: title ?? '', authorName: session.user.name });
    }

    // Newly added mentions notify only while the post is public (an edit that fell
    // back to pending is picked up on approval). Idempotent (already-notified members are skipped), never throws.
    if (newModerationStatus === 'approved') await notifyMentions(db, {
      actorId: userId, mentions, sourceId: String(announcementId), kind: 'post',
      target: moderationTarget('announcement', String(announcementId), title ?? ''),
    });

    if (newModerationStatus === 'approved' && newBroadcast && !existingAnnouncement.broadcast?.notifiedAt) {
      const n = await notifyAdminHint(db, {
        actorId: userId, sourceId: String(announcementId), kind: 'post',
        target: moderationTarget('announcement', String(announcementId), title ?? ''),
        excludedHandles: newBroadcast.excludedHandles,
      });
      await announcementsCollection.updateOne(
        { _id: new ObjectId(announcementId) },
        { $set: { 'broadcast.notifiedAt': new Date(), 'broadcast.recipients': n } }
      );
    }

    // Construct author object from session
    const author = {
      _id: userId,
      name: session.user.name,
      email: session.user.email,
      image: session.user.image,
      roleBadge: 'resident'
    };

    const updatedAnnouncement = {
      ...shapePostForViewer(updateResult as any, userId),
      author
    };

    // Flagged edit: say so, like topic edits do
    const heldResult = resubmitResult ?? mergedModerationResult;
    if (heldResult) {
      return new Response(
        JSON.stringify({
          announcement: updatedAnnouncement,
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
        announcement: updatedAnnouncement,
        message: 'Announcement updated successfully'
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      }
    );
  } catch (error) {
    console.error('Announcement update error:', error);
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
};
