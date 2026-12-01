import { test } from 'node:test';
import assert from 'node:assert/strict';
import { executeSourceCrawl } from '../worker/crawler.ts';
import { applyLifecycleStatus, verifyEvent } from '../src/services/dataVerifier.ts';
import { INITIAL_EVENTS } from '../src/services/mockData.ts';

async function crawl(respond: () => Promise<Response>) {
  const real = globalThis.fetch;
  globalThis.fetch = respond as typeof fetch;
  try {
    return await executeSourceCrawl('src_lawctopus');
  } finally {
    globalThis.fetch = real;
  }
}

const feed = (items: string) => async () => new Response(`<rss><channel>${items}</channel></rss>`);
const item = (title: string, pubDate: string) =>
  `<item><title>${title}</title><link>https://source.example.test/post</link><pubDate>${pubDate}</pubDate></item>`;

test('an empty feed produces no events', async () => {
  const result = await crawl(feed(''));
  assert.deepEqual(result.events, []);
  assert.deepEqual(result.errors, []);
});

test('an unreachable feed is an error, not an invented event', async () => {
  for (const respond of [async () => { throw new Error('down'); }, async () => new Response('', { status: 500 })]) {
    const result = await crawl(respond);
    assert.deepEqual(result.events, []);
    assert.equal(result.errors.length, 1);
  }
});

test('details a post does not state stay unknown', async () => {
  const [event] = (await crawl(feed(item('National Debate Championship', 'Mon, 19 Oct 2026 10:00:00 GMT')))).events;
  const unknown = [
    'organizer', 'competition_format', 'description', 'registration_open_at', 'registration_deadline',
    'event_start_at', 'event_end_at', 'event_timezone', 'location_name', 'city', 'region', 'country',
    'eligibility_text', 'fee_amount', 'fee_currency', 'awards', 'certificates', 'beginner_friendly',
    'contact_info', 'last_verified_at',
  ] as const;
  for (const key of unknown) assert.equal(event[key], null, key);
  assert.deepEqual(event.committees, []);
  assert.deepEqual(event.topics, []);
  assert.equal(event.mode, 'unknown');
  assert.equal(event.fee_status, 'unknown');
  assert.equal(event.participation_type, 'unknown');
  assert.equal(event.registration_status, 'upcoming_unverified');
  assert.equal(event.data_confidence, 'low');
  assert.equal(event.needs_review, true);
});

test('a stated deadline is read using the year the post was published', async () => {
  const [same] = (await crawl(feed(item('Debate Open: Register by Nov 20', 'Mon, 19 Oct 2026 10:00:00 GMT')))).events;
  assert.equal(same.registration_deadline!.slice(0, 10), '2026-11-20');
  assert.equal(same.event_start_at, null);

  const [wrapped] = (await crawl(feed(item('Debate Open: Register by Jan 5', 'Sun, 20 Dec 2026 10:00:00 GMT')))).events;
  assert.equal(wrapped.registration_deadline!.slice(0, 10), '2027-01-05');

  const [old] = (await crawl(feed(item('Debate Open: Register by Mar 3', 'Sun, 01 Mar 2020 10:00:00 GMT')))).events;
  assert.equal(old.registration_deadline!.slice(0, 10), '2020-03-03');
  assert.equal(old.registration_status, 'closed');
});

const POSTED = 'Mon, 19 Oct 2026 10:00:00 GMT';
const crawlOne = async (title: string) => (await crawl(feed(item(title, POSTED)))).events[0];

test('words are matched whole, so look-alikes are not events', async () => {
  for (const title of ['Community cleanup drive', 'Communication skills for engineers', 'Immunology seminar']) {
    assert.equal(await crawlOne(title), undefined, title);
  }
});

test('a place, format or fee is not guessed from part of another word', async () => {
  const event = await crawlOne('Debate challenge with increased prizes for freedom of speech');
  assert.equal(event.city, null);
  assert.equal(event.mode, 'unknown');
  assert.equal(event.fee_status, 'unknown');
});

test('real mentions are still recognised, including short conference names and plurals', async () => {
  const cases: [string, string, string | null][] = [
    ['SIMUN Pune 2026 conference', 'mun', 'Pune'],
    ['School MUNs in Delhi NCR', 'mun', 'Delhi'],
    ['Debaters and debating societies meet in Mumbai', 'parliamentary_debate', 'Mumbai'],
    ['Moot court competitions in Bengaluru', 'moot_court', 'Bangalore'],
    ['Public speaking workshops, Chennai', 'workshop', 'Chennai'],
    ['Inter-college oratory competition', 'public_speaking', null],
  ];
  for (const [title, category, city] of cases) {
    const event = await crawlOne(title);
    assert.ok(event, title);
    assert.equal(event.primary_category, category, title);
    assert.equal(event.city, city, title);
  }
  assert.equal((await crawlOne('Online debate in the college hall')).mode, 'online');
  assert.equal((await crawlOne('Debate in the main auditorium')).mode, 'offline');
});

test('dates never reopen a closed event', () => {
  const event = { ...INITIAL_EVENTS[0], registration_status: 'closed' as const, registration_deadline: '2031-01-01T00:00:00Z', event_end_at: null };
  assert.equal(applyLifecycleStatus(event, new Date('2030-01-01T00:00:00Z')).registration_status, 'closed');
});

test('an event with no known deadline is not rated high confidence', () => {
  const event = { ...INITIAL_EVENTS[0], official_event_url: 'https://mymun.com/x', registration_url: 'https://mymun.com/x', organizer: 'Organiser', registration_deadline: null };
  assert.notEqual(verifyEvent(event).confidence, 'high');
});

test('sample events carry no machine-guessed event dates', () => {
  const guessed = INITIAL_EVENTS.filter(e =>
    e.id.startsWith('ev_crawled_') && (e.event_start_at !== null || e.event_end_at !== null));
  assert.deepEqual(guessed.map(e => e.id), []);
});
