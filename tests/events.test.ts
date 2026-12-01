import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deadlineState, eventLink, eventsOn, groupDeadlines, monthCells, nextStage, stageOf } from '../src/utils/events.ts';
import { INITIAL_EVENTS } from '../src/services/mockData.ts';
import type { EventRecord } from '../src/types/index.ts';

// Local-time dates, so the calendar-day arithmetic is the same in every time zone
const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).toISOString();
const NOW = new Date(2026, 11, 1, 9);
const event = (fields: Partial<EventRecord>): EventRecord => ({
  ...INITIAL_EVENTS[0], id: 'e', registration_status: 'open', registration_deadline: null, ...fields,
});

test('every tracking status belongs to a stage, and stages move forward', () => {
  const stages = ['interested', 'shortlisted', 'planning_to_apply', 'applied', 'registered', 'preparing', 'participated', 'won_award', 'not_participating']
    .map(s => stageOf(s as any));
  assert.deepEqual(stages, ['saved', 'saved', 'planning', 'applied', 'confirmed', 'confirmed', 'done', 'done', 'done']);
  assert.equal(nextStage('saved')!.status, 'planning_to_apply');
  assert.equal(nextStage('planning')!.status, 'applied');
  assert.equal(nextStage('applied')!.status, 'registered');
  assert.equal(nextStage('confirmed')!.status, 'participated');
  assert.equal(nextStage('done'), null);
});

test('a deadline reads as days left, and an unknown one says so', () => {
  const state = (fields: Partial<EventRecord>) => deadlineState(event(fields), NOW);
  assert.deepEqual(state({ registration_deadline: at(2026, 12, 1, 23) }), { text: 'Closes today', short: 'Today', tone: 'urgent' });
  assert.deepEqual(state({ registration_deadline: at(2026, 12, 2, 1) }), { text: 'Closes tomorrow', short: '1d', tone: 'urgent' });
  assert.deepEqual(state({ registration_deadline: at(2026, 12, 4) }), { text: 'Closes in 3 days', short: '3d', tone: 'urgent' });
  assert.deepEqual(state({ registration_deadline: at(2026, 12, 7) }), { text: 'Closes in 6 days', short: '6d', tone: 'soon' });
  assert.deepEqual(state({ registration_deadline: at(2026, 12, 20) }), { text: 'Open', short: '19d', tone: 'open' });
  assert.equal(state({ registration_deadline: at(2026, 12, 20), registration_status: 'opening_soon' }).text, 'Opens soon');
  assert.deepEqual(state({}), { text: 'Date not announced', short: 'TBA', tone: 'unknown' });
  assert.equal(state({ registration_deadline: at(2026, 11, 20) }).tone, 'closed');
  assert.equal(state({ registration_deadline: at(2026, 12, 20), registration_status: 'closed' }).text, 'Closed');
  assert.equal(state({ registration_status: 'cancelled' }).text, 'Cancelled');
});

test('deadlines are grouped by how soon they close, soonest first', () => {
  const list = [
    event({ id: 'later', registration_deadline: at(2027, 1, 16) }),
    event({ id: 'month', registration_deadline: at(2026, 12, 18) }),
    event({ id: 'week2', registration_deadline: at(2026, 12, 7) }),
    event({ id: 'week1', registration_deadline: at(2026, 12, 1, 23) }),
    event({ id: 'tba' }),
    event({ id: 'gone', registration_deadline: at(2026, 11, 1) }),
  ];
  assert.deepEqual(
    groupDeadlines(list, NOW).map(g => [g.title, g.events.map(e => e.id)]),
    [['This week', ['week1', 'week2']], ['Later this month', ['month']], ['After December', ['later']], ['Date not announced', ['tba']]],
  );
});

test('a month starts on Monday and holds every day once', () => {
  const cells = monthCells(2026, 11); // December 2026 begins on a Tuesday
  assert.equal(cells.length % 7, 0);
  assert.equal(cells[0], null);
  assert.equal(cells[1]!.getDate(), 1);
  assert.equal(cells.filter(Boolean).length, 31);
});

test('a calendar day shows deadlines and the events running that day', () => {
  const list = [
    event({ id: 'closes', registration_deadline: at(2026, 12, 9, 23) }),
    event({ id: 'runs', event_start_at: at(2026, 12, 8), event_end_at: at(2026, 12, 10) }),
    event({ id: 'one-day', event_start_at: at(2026, 12, 9), event_end_at: null }),
    event({ id: 'other', registration_deadline: at(2026, 12, 11), event_start_at: at(2026, 12, 12) }),
  ];
  const day = eventsOn(list, new Date(2026, 11, 9));
  assert.deepEqual(day.closing.map(e => e.id), ['closes']);
  assert.deepEqual(day.running.map(e => e.id), ['runs', 'one-day']);
});

test('the register button says where it really goes', () => {
  const link = (registration_url: string | null, official_event_url: string | null = null) =>
    eventLink(event({ registration_url, official_event_url, primary_category: 'mun' }));
  assert.deepEqual(link('https://club.example.org/apply'), { url: 'https://club.example.org/apply', label: 'Register on organiser site' });
  assert.equal(link(null, 'https://club.example.org/')!.url, 'https://club.example.org/');
  assert.equal(link('https://news.google.com/rss/articles/abc')!.label, 'Read the source article');
  assert.equal(link('https://news.google.com/rss/articles/abc')!.url, 'https://news.google.com/rss/articles/abc');
  assert.equal(link(null), null);
  assert.equal(link('javascript:alert(1)'), null);
});
