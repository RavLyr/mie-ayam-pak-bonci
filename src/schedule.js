// Auto hours (ADR-0015). Cloudflare cron triggers fire in UTC; the warung
// keeps WIB (UTC+7, no daylight saving), so both boundaries are plain
// arithmetic on the UTC timestamp. The warung runs Monday-Saturday WIB:
// Sunday stays closed by default (manual control still wins, so the operator
// can open manually on Sunday).
//
//   "0 3 * * 1-6"  -> 10:00 WIB: open the warung, stock resets like a manual open
//   "0 10 * * 1-6" -> 17:00 WIB: close the warung, stock is preserved
//
// 03:00 and 10:00 UTC fall on the same WIB calendar date, so UTC day-of-week
// 1-6 is Monday-Saturday in WIB. Both crons are skipped on Sunday in code.
// A Saturday close says "Senin, 10.00" because the next open is Monday.
//
// A manual action always stands. The one lasting rule: a manual close before
// 10:00 WIB holds that day's automatic open, so closing in the morning
// because the gas ran out is not undone at 10:00. Any other manual close
// leaves the next morning's open alone. Turning auto hours off in /kelola
// stops both triggers until it is turned back on.

import {
  closeStore,
  getSettings,
  getStore,
  openStore,
  saveSetting
} from './db.js';

export const OPEN_CRON = '0 3 * * 1-6';
export const CLOSE_CRON = '0 10 * * 1-6';

// What the customer sees while the warung is closed by the schedule:
// "Tutup · Sudah lewat jam buka" plus "Buka lagi: Besok, 10.00" (or
// "Senin, 10.00" after the Saturday close).
export const SCHEDULE_CLOSE_REASON = 'Sudah lewat jam buka';
export const SCHEDULE_REOPEN_NOTE = 'Besok, 10.00';
export const SCHEDULE_REOPEN_NOTE_SATURDAY = 'Senin, 10.00';

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const OPEN_MINUTES = 10 * 60;

// Minutes since WIB midnight.
export function wibMinutes(date) {
  return Math.floor((date.getTime() + WIB_OFFSET_MS) / 60000) % 1440;
}

// Calendar date in WIB, YYYY-MM-DD.
export function wibDate(date) {
  return new Date(date.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10);
}

// Weekday in WIB: 0 = Sunday ... 6 = Saturday.
export function wibWeekday(date) {
  return new Date(date.getTime() + WIB_OFFSET_MS).getUTCDay();
}

// The warung runs Monday-Saturday; Sunday is closed by default.
export function isOpenDay(date) {
  return wibWeekday(date) !== 0;
}

// Reopen estimate shown after a scheduled close. Saturday's next open is
// Monday, so "Besok" would be wrong.
export function reopenNoteForClose(date) {
  return wibWeekday(date) === 6
    ? SCHEDULE_REOPEN_NOTE_SATURDAY
    : SCHEDULE_REOPEN_NOTE;
}

export function intentForCron(cron) {
  if (cron === OPEN_CRON) return 'open';
  if (cron === CLOSE_CRON) return 'close';
  return null;
}

// The WIB day whose automatic open a manual close holds. Only a close
// before 10:00 holds anything.
export function holdDateForManualClose(date) {
  return wibMinutes(date) < OPEN_MINUTES ? wibDate(date) : null;
}

export async function runSchedule(env, cron, now = new Date()) {
  const intent = intentForCron(cron);
  if (!intent) return { action: 'ignored', reason: 'unknown_cron' };

  const db = env.DB;
  const settings = await getSettings(db, ['auto_hours', 'auto_hold_date']);
  if (settings.auto_hours === '0') {
    return { action: 'skipped', reason: 'auto_off' };
  }

  // Sunday stays closed: neither open nor auto-close, no hold writes.
  if (!isOpenDay(now)) {
    return { action: 'skipped', reason: 'sunday' };
  }

  const stamp = now.toISOString();
  const today = wibDate(now);
  const holdDate = settings.auto_hold_date || null;

  // A hold only covers one WIB day. Anything older is stale.
  if (holdDate && holdDate !== today) {
    await saveSetting(db, 'auto_hold_date', '', stamp);
  }

  const store = await getStore(db);

  if (intent === 'close') {
    if (!store.isOpen) return { action: 'noop', reason: 'already_closed' };
    await closeStore(
      db,
      {
        reason: SCHEDULE_CLOSE_REASON,
        note: null,
        reopenEstimate: reopenNoteForClose(now)
      },
      stamp,
      'schedule'
    );
    return { action: 'closed' };
  }

  if (holdDate === today) {
    await saveSetting(db, 'auto_hold_date', '', stamp);
    return { action: 'skipped', reason: 'manual_close' };
  }
  if (store.isOpen) return { action: 'noop', reason: 'already_open' };

  await openStore(db, stamp, 'schedule');
  return { action: 'opened' };
}
