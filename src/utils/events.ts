// What the screens need to know about an event: its stage, its deadline and its link.

import { differenceInCalendarDays, format } from 'date-fns';
import type { EventRecord, TrackingStatus } from '../types';
import { CATEGORY_LABELS } from '../types/index.ts';
import { resolveSafeCircuitUrl } from '../services/dataVerifier.ts';

// --- Tracking stages ---
export type Stage = 'saved' | 'planning' | 'applied' | 'confirmed' | 'done';

/** `status` is what an event gets when it is moved into the stage. */
export const STAGES: { id: Stage; label: string; status: TrackingStatus }[] = [
  { id: 'saved', label: 'Saved', status: 'shortlisted' },
  { id: 'planning', label: 'Planning', status: 'planning_to_apply' },
  { id: 'applied', label: 'Applied', status: 'applied' },
  { id: 'confirmed', label: 'Confirmed', status: 'registered' },
  { id: 'done', label: 'Done', status: 'participated' },
];

const STAGE_OF: Record<TrackingStatus, Stage> = {
  interested: 'saved', shortlisted: 'saved', planning_to_apply: 'planning', applied: 'applied',
  registered: 'confirmed', preparing: 'confirmed',
  participated: 'done', won_award: 'done', not_participating: 'done',
};

export const stageOf = (status: TrackingStatus): Stage => STAGE_OF[status] ?? 'saved';

export const nextStage = (stage: Stage) => STAGES[STAGES.findIndex(s => s.id === stage) + 1] ?? null;

// --- Deadlines ---
export type Tone = 'urgent' | 'soon' | 'open' | 'upcoming' | 'closed' | 'unknown';

export function deadlineState(event: EventRecord, now: Date = new Date()): { text: string; short: string; tone: Tone } {
  const ended = (text: string): { text: string; short: string; tone: Tone } => ({ text, short: text, tone: 'closed' });
  if (event.registration_status === 'cancelled') return ended('Cancelled');
  if (event.registration_status === 'postponed') return { text: 'Postponed', short: 'TBA', tone: 'unknown' };
  if (event.registration_status === 'closed' || event.registration_status === 'completed') return ended('Closed');

  const deadline = event.registration_deadline ? new Date(event.registration_deadline) : null;
  if (!deadline || isNaN(deadline.getTime())) return { text: 'Date not announced', short: 'TBA', tone: 'unknown' };
  if (deadline < now) return ended('Closed');

  const days = differenceInCalendarDays(deadline, now);
  if (days === 0) return { text: 'Closes today', short: 'Today', tone: 'urgent' };
  if (days === 1) return { text: 'Closes tomorrow', short: '1d', tone: 'urgent' };
  if (days <= 7) return { text: `Closes in ${days} days`, short: `${days}d`, tone: days <= 3 ? 'urgent' : 'soon' };
  return event.registration_status === 'opening_soon'
    ? { text: 'Opens soon', short: `${days}d`, tone: 'upcoming' }
    : { text: 'Open', short: `${days}d`, tone: 'open' };
}

/** Still-open events grouped by how soon registration closes. Empty groups are left out. */
export function groupDeadlines(events: EventRecord[], now: Date = new Date()) {
  const open = events.filter(e => deadlineState(e, now).tone !== 'closed');
  const dated = open
    .filter(e => deadlineState(e, now).tone !== 'unknown')
    .sort((a, b) => a.registration_deadline!.localeCompare(b.registration_deadline!));
  const daysLeft = (e: EventRecord) => differenceInCalendarDays(new Date(e.registration_deadline!), now);
  const thisMonth = (e: EventRecord) => format(new Date(e.registration_deadline!), 'yyyy-MM') === format(now, 'yyyy-MM');

  return [
    { title: 'This week', events: dated.filter(e => daysLeft(e) < 7) },
    { title: 'Later this month', events: dated.filter(e => daysLeft(e) >= 7 && thisMonth(e)) },
    { title: `After ${format(now, 'MMMM')}`, events: dated.filter(e => daysLeft(e) >= 7 && !thisMonth(e)) },
    { title: 'Date not announced', events: open.filter(e => deadlineState(e, now).tone === 'unknown') },
  ].filter(group => group.events.length > 0);
}

/** The days of a month in Monday-first weeks; null fills the blanks. */
export function monthCells(year: number, month: number): (Date | null)[] {
  const blanks = (new Date(year, month, 1).getDay() + 6) % 7;
  const length = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = [
    ...Array<null>(blanks).fill(null),
    ...Array.from({ length }, (_, i) => new Date(year, month, i + 1)),
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

/** What falls on one calendar day: registrations closing, and events running. */
export function eventsOn(events: EventRecord[], date: Date) {
  const key = format(date, 'yyyy-MM-dd');
  const dayOf = (value: string) => format(new Date(value), 'yyyy-MM-dd');
  return {
    closing: events.filter(e => e.registration_deadline && dayOf(e.registration_deadline) === key),
    running: events.filter(e => e.event_start_at
      && dayOf(e.event_start_at) <= key && key <= dayOf(e.event_end_at || e.event_start_at)),
  };
}

/** City, or "Online"; null when neither is known. */
export const placeOf = (event: EventRecord) => (event.mode === 'online' ? 'Online' : event.city || null);

/** Category and place, e.g. "Model United Nations · Mumbai". */
export const eventSubtitle = (event: EventRecord) =>
  [CATEGORY_LABELS[event.primary_category] || event.primary_category, placeOf(event)].filter(Boolean).join(' · ');

/** A saved event's preparation list; anything unreadable counts as empty. */
export function parseChecklist(value: string | null | undefined): { text: string; done: boolean }[] {
  try {
    const list: unknown = JSON.parse(value || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

// --- Links ---
/** Where the main button on an event goes, with a label that says so. Null if there is no web link. */
export function eventLink(event: EventRecord): { url: string; label: string } | null {
  const raw = (event.registration_url || event.official_event_url || '').trim();
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  if (parsed.hostname === 'news.google.com') return { url: raw, label: 'Read the source article' };

  const safe = resolveSafeCircuitUrl(raw, event.primary_category);
  return safe === raw
    ? { url: raw, label: 'Register on organiser site' }
    : { url: safe, label: 'Browse similar listings' };
}
