import { stripLikedBy } from '../../../../lib/forum/commentLike';
import type { APIRoute } from 'astro';
import { connectDB } from '../../../../lib/mongodb';
import { ObjectId } from 'mongodb';
import type { Event, EditHistory, FlaggedContent } from '../../../../types';
import { EventUpdateSchema } from '../../../../schemas/forum.schema';
import { parseRequestBody } from '../../../../schemas/validation.utils';
import { isOwner } from '../../../../utils/authHelpers';
import {
  moderateText,
  checkSpamWithGPT,
  createFlaggedContentRecord,
  mergeModerationResults
} from '../../../../lib/moderation';
import { requireMemberSession } from '../../../../lib/auth';
import { alertModerationFlagged } from '../../../../lib/adminAlerts';
import { moveChange, originalStart, mergeChange } from '../../../../lib/calendar/eventMove';
import { normalizeSecondCategory } from '../../../../lib/calendar/categories';
import { tellAboutMove, sendOwedMoveNotice } from '../../../../lib/calendar/eventMoveNotify';
import { resubmitOutcome, eventChanged } from '../../../../lib/moderation/resubmitRule';
import { eventRowInfo } from '../../../../lib/moderation/queueRowContent';
import { resolveRejectedRows, insertResubmissionRow, readStatusFilter, EDIT_CONFLICT_BODY, closeStalePendingRows } from '../../../../lib/moderation/resubmitStore';

export const PUT: APIRoute = async ({ request, params }) => {
  try {
    // Session + live ban check (401 / 403 pre-shaped) — see requireMemberSession.
    const gate = await requireMemberSession(request);
    if (!gate.ok) return gate.response;
    const { session, userId } = gate;
    const eventId = params.id;

    if (!eventId || !ObjectId.isValid(eventId)) {
      return new Response(JSON.stringify({ error: 'Invalid event ID' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const validation = await parseRequestBody(request, EventUpdateSchema);

    if (!validation.success) {
      return validation.response;
    }

    const { title, body, startDate, endDate, location, category, category2, capacity, allDay, visibility, tags } = validation.data;

    const db = await connectDB();
    const eventsCollection = db.collection<Event>('events');

    const existingEvent = await eventsCollection.findOne({ _id: new ObjectId(eventId) });

    if (!existingEvent) {
      return new Response(JSON.stringify({ error: 'Event not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    if (!isOwner(existingEvent.author, userId)) {
      return new Response(JSON.stringify({ error: 'You can only edit your own events' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Block edits while the event is under moderation or warning-labelled.
    // Mirrors the topics-edit gate at /api/topics/edit/[id].ts. Author can
    // delete + recreate if they want to amend.
    // A REJECTED event (no warning label) may be edited since 2026-12-17: the member's edit goes
    // back to the queue, the admin's republishes it (src/lib/moderation/resubmitRule.ts).
    const isAdmin = session.user.role === 'admin';
    const outcome = resubmitOutcome({
      moderationStatus: existingEvent.moderationStatus,
      hasWarningLabel: existingEvent.hasWarningLabel,
      isAdmin,
      // an omitted field keeps the stored value, so it is no change
      changed: eventChanged(existingEvent, {
        title: title ?? existingEvent.title,
        body: body ?? existingEvent.body,
        tags: tags ?? existingEvent.tags,
        location: location ?? existingEvent.location,
        startDate: startDate ?? existingEvent.startDate,
        endDate: endDate ?? existingEvent.endDate,
        category: category ?? existingEvent.category,
        // absent = untouched, null = removed (see the second-category block below)
        category2: category2 !== undefined ? category2 : existingEvent.category2,
        capacity: capacity ?? existingEvent.capacity,
        visibility: visibility ?? existingEvent.visibility,
        allDay: allDay ?? existingEvent.allDay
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

    // Re-run moderation on the edited content. Build the same composite
    // string as events/create.ts so the same thresholds apply.
    const nextTitle = title ?? existingEvent.title;
    const nextBody = body ?? existingEvent.body ?? '';
    const nextLocation = location ?? existingEvent.location ?? '';
    const nextTags = tags ?? existingEvent.tags ?? [];
    // Admins are exempt from AI moderation (their content is auto-approved —
    // they run the review queue). Skips the OpenAI calls entirely.
    const skipModeration = isAdmin;

    let mergedResult: ReturnType<typeof mergeModerationResults> = null;
    if (!skipModeration) {
      const contentText = `${nextTitle}\n\n${nextBody}\n\n${nextLocation}`;

      const moderationChecks: Promise<any>[] = [
        moderateText(contentText),
        checkSpamWithGPT(contentText, 'neighborhood community event')
      ];
      if (nextTags.length) {
        moderationChecks.push(moderateText(nextTags.join(' ')));
      }

      const [mainModerationResult, spamResult, tagsModerationResult] =
        await Promise.all(moderationChecks);
      const resultsToMerge = [mainModerationResult, spamResult];
      if (tagsModerationResult) resultsToMerge.push(tagsModerationResult);
      mergedResult = mergeModerationResults(...resultsToMerge);
    }

    const editHistoryEntry: EditHistory = {
      originalTitle: existingEvent.title,
      originalBody: existingEvent.body || '',
      editedAt: new Date(),
      editedBy: userId
    };

    // Build update object with only provided fields
    const updateFields: any = {
      isEdited: true,
      lastEditedAt: new Date(),
      updatedAt: new Date()
    };

    if (title !== undefined) updateFields.title = title;
    if (body !== undefined) updateFields.body = body;
    if (startDate !== undefined) updateFields.startDate = new Date(startDate);
    if (endDate !== undefined) updateFields.endDate = new Date(endDate);
    if (location !== undefined) updateFields.location = location;
    if (category !== undefined) updateFields.category = category;
    // Second category: absent = untouched, null = removed. A value equal to the
    // main category (the new one, or the stored one) is dropped — also when only
    // the MAIN category changed onto the stored second one.
    const unsetFields: Record<string, ''> = {};
    {
      const mainAfter = category ?? existingEvent.category ?? 'kiez';
      const secondAfter = normalizeSecondCategory(
        mainAfter,
        category2 !== undefined ? category2 : existingEvent.category2
      );
      if (secondAfter) {
        if (category2 !== undefined) updateFields.category2 = secondAfter;
      } else if (existingEvent.category2 !== undefined) {
        unsetFields.category2 = '';
      }
    }
    if (capacity !== undefined) updateFields.capacity = capacity;
    if (allDay !== undefined) updateFields.allDay = allDay;
    if (visibility !== undefined) updateFields.visibility = visibility;
    if (tags !== undefined) updateFields.tags = tags;

    // Flip status back to pending if any check flagged; otherwise stay approved.
    // A rejected event: the member's edit is always held, the admin's republishes it.
    const held = outcome === 'resubmit' || (outcome !== 'republish' && !!mergedResult);
    if (held) {
      updateFields.moderationStatus = 'pending';
      updateFields.rejectionReason = null;
    } else if (outcome === 'republish') {
      updateFields.moderationStatus = 'approved';
      updateFields.rejectionReason = null;
    }

    // „Termin verschoben": did this edit change when or where? (pure rules: lib/calendar/eventMove.ts)
    const moved = moveChange(existingEvent, {
      startDate: updateFields.startDate ?? existingEvent.startDate,
      endDate: updateFields.endDate ?? existingEvent.endDate,
      allDay: allDay ?? existingEvent.allDay,
      location: location ?? existingEvent.location
    });
    // The tag names the FIRST start as „ursprünglich"; an event moved back to it loses the tag.
    let backAtOriginal = false;
    if (moved === 'date' || moved === 'both') {
      const original = originalStart(existingEvent, updateFields.startDate ?? existingEvent.startDate);
      if (original) {
        updateFields.movedAt = new Date();
        updateFields.movedFromStart = original;
      } else {
        backAtOriginal = true;
      }
    }
    // A held edit hides the event, so the notice waits for the admin's approval. A notice that is
    // ALREADY owed (a rejected event keeps it) is merged, never overwritten: two different kinds
    // become 'both' (mergeChange, the same rule the bell rows use). The admin's republish takes the
    // same route: sendOwedMoveNotice below tells everyone once, whatever is owed.
    if (moved && (held || outcome === 'republish')) {
      updateFields.moveNoticeOwed = mergeChange([existingEvent.moveNoticeOwed], moved);
    }

    const updateResult = await eventsCollection.findOneAndUpdate(
      // the status that was READ is part of the filter (AI check = seconds) -> 409, nothing else written
      { _id: new ObjectId(eventId), ...readStatusFilter(existingEvent.moderationStatus) },
      {
        $set: updateFields,
        $push: {
          editHistory: editHistoryEntry
        },
        ...(backAtOriginal || Object.keys(unsetFields).length
          ? { $unset: { ...(backAtOriginal ? { movedAt: '', movedFromStart: '' } : {}), ...unsetFields } }
          : {})
      },
      { returnDocument: 'after' }
    );

    if (!updateResult) {
      return new Response(EDIT_CONFLICT_BODY, {
        status: 409,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Everyone who answered or saved the event hears about the move (never throws; a held edit
    // is announced on approval instead).
    if (moved && !held && outcome !== 'republish') {
      await tellAboutMove(db, updateResult, moved, userId);
    }

    // A member's edit of a rejected event: ONE queue row whatever the AI said; the old rejected rows are done.
    let resubmitResult: ReturnType<typeof mergeModerationResults> = null;
    if (outcome === 'resubmit') {
      try {
        resubmitResult = await insertResubmissionRow(db, {
          contentType: 'event',
          contentId: eventId,
          content: { title: nextTitle, body: nextBody, tags: nextTags, eventInfo: eventRowInfo(updateResult) },
          author: { id: userId, name: session.user.name, email: session.user.email },
          aiResult: mergedResult
        });
      } catch (err) {
        // no queue row = nobody could ever release it: put the event back to rejected, then answer 500
        await eventsCollection.updateOne(
          { _id: new ObjectId(eventId) },
          { $set: { moderationStatus: 'rejected', rejectionReason: (existingEvent as any).rejectionReason ?? null } as any }
        );
        throw err;
      }
    }
    if (outcome === 'republish') {
      await closeStalePendingRows(db, 'event', eventId);
      // tells everyone about a move (this edit's and one a rejected event was still owing), once
      await sendOwedMoveNotice(db, { contentType: 'event', contentId: eventId });
    }
    if (outcome === 'resubmit' || outcome === 'republish') {
      await resolveRejectedRows(db, 'event', eventId);
    }

    // Write a new flagged content record so the admin queue surfaces the edit.
    if (mergedResult && outcome !== 'resubmit') {
      const flaggedCollection = db.collection<FlaggedContent>('flaggedContent');
      const flaggedRecord = createFlaggedContentRecord(
        'event',
        { title: nextTitle, body: nextBody, tags: nextTags, eventInfo: eventRowInfo(updateResult) },
        {
          id: userId,
          name: session.user.name || undefined,
          email: session.user.email || undefined
        },
        mergedResult
      );
      flaggedRecord.contentId = eventId;
      await flaggedCollection.insertOne(flaggedRecord as FlaggedContent);
      await alertModerationFlagged({ contentType: 'event', title: nextTitle, authorName: session.user.name });
    }

    // Construct author object from session
    const author = {
      _id: userId,
      name: session.user.name,
      email: session.user.email,
      image: session.user.image,
      roleBadge: 'resident'
    };

    const updatedEvent = {
      ...updateResult,
      author
    };

    const heldResult = resubmitResult ?? mergedResult;
    if (heldResult) {
      return new Response(
        JSON.stringify({
          event: stripLikedBy(updatedEvent as any),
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
        event: stripLikedBy(updatedEvent as any),
        message: 'Event updated successfully'
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      }
    );
  } catch (error) {
    console.error('Event update error:', error);
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
};
