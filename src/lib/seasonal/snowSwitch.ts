// The stored snow switch (server-only): one document `{ _id: 'snow' }` in `siteSettings`.
// KioskLayout asks on every member page, so the answer is kept in memory for a few minutes per
// server instance — a press on /admin/schnee therefore reaches every member within that time
// (at once on the instance that took the press). A failed read never breaks a page: the
// calendar decides then.
import { connectDB } from '../mongodb';
import { parseSnowSwitch, snowState, type SnowState, type SnowSwitch } from './snow';

const COLLECTION = 'siteSettings';
const ID = 'snow';
const KEEP_MS = 5 * 60 * 1000;

type SettingDoc = { _id: string; mode?: string; untilDay?: string; setAt?: Date; setBy?: string };

let kept: { at: number; value: SnowSwitch | null } | null = null;

export async function readSnowSwitch(opts: { fresh?: boolean } = {}): Promise<SnowSwitch | null> {
  const now = Date.now();
  if (!opts.fresh && kept && now - kept.at < KEEP_MS) return kept.value;
  try {
    const db = await connectDB();
    const doc = await db.collection<SettingDoc>(COLLECTION).findOne({ _id: ID });
    kept = { at: now, value: parseSnowSwitch(doc) };
  } catch {
    // Keep the last known answer if there is one, and do not ask again on every page.
    kept = { at: now, value: kept?.value ?? null };
  }
  return kept.value;
}

/** `null` removes the switch (the calendar decides again). */
export async function writeSnowSwitch(value: SnowSwitch | null, adminId: string): Promise<void> {
  const col = (await connectDB()).collection<SettingDoc>(COLLECTION);
  if (value) {
    await col.updateOne(
      { _id: ID },
      { $set: { mode: value.mode, untilDay: value.untilDay, setAt: new Date(), setBy: adminId } },
      { upsert: true },
    );
  } else {
    await col.deleteOne({ _id: ID });
  }
  kept = { at: Date.now(), value };
}

/** Is it snowing now? `fresh` skips the memory (the admin page shows the stored truth). */
export async function currentSnow(now: Date, opts: { fresh?: boolean } = {}): Promise<SnowState> {
  return snowState(now, await readSnowSwitch(opts));
}
