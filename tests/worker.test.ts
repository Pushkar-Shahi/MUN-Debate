import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from '../worker/index.ts';

const MIGRATIONS = new URL('../migrations/', import.meta.url);

function applyMigrations(sqlite: DatabaseSync, filter: (name: string) => boolean = () => true) {
  for (const name of readdirSync(MIGRATIONS).sort().filter(filter)) {
    sqlite.exec(readFileSync(new URL(name, MIGRATIONS), 'utf8'));
  }
}

// The part of the D1 API the worker uses, on top of Node's built-in SQLite.
function createDb() {
  const sqlite = new DatabaseSync(':memory:');
  applyMigrations(sqlite);
  const statement = (sql: string, args: any[] = []): any => ({
    bind: (...next: any[]) => statement(sql, next),
    first: async () => sqlite.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: sqlite.prepare(sql).all(...args) }),
    run: async () => ({ meta: sqlite.prepare(sql).run(...args) }),
  });
  return { sqlite, prepare: (sql: string) => statement(sql) };
}

// The browser sends a key derived from the password; to the server it is 64 hex characters.
const KEY = 'ab12'.repeat(16);
const OTHER_KEY = 'cd34'.repeat(16);
const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();

function createApp({ allowAttempts = true } = {}) {
  const db = createDb();
  const env: any = {
    DB: db,
    AUTH_LIMITER: { limit: async () => ({ success: allowAttempts }) },
    ASSETS: { fetch: async () => new Response('page') },
  };

  async function call(method: string, path: string, opts: { body?: unknown; cookie?: string; origin?: string } = {}) {
    const headers: Record<string, string> = {};
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
    if (opts.cookie) headers.Cookie = opts.cookie;
    if (opts.origin) headers.Origin = opts.origin;
    const body = opts.body === undefined ? undefined
      : typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body);
    const res = await worker.fetch(new Request(`https://app.test${path}`, { method, headers, body }), env);
    const json: any = await res.clone().json().catch(() => null);
    return { status: res.status, json, setCookie: res.headers.get('Set-Cookie') ?? '' };
  }

  async function signUp(email: string, { admin = false } = {}) {
    const res = await call('POST', '/api/auth/signup', { body: { name: 'Test', email, passwordKey: KEY } });
    assert.equal(res.status, 201);
    if (admin) db.sqlite.prepare("UPDATE users SET role = 'admin' WHERE email = ?").run(email);
    return res.setCookie.split(';')[0];
  }

  async function createEvent(cookie: string, fields: Record<string, unknown>) {
    const res = await call('POST', '/api/events', { cookie, body: { title: 'Open Debate', ...fields } });
    assert.equal(res.status, 201);
    return res.json.data.id as string;
  }

  return { db, env, call, signUp, createEvent };
}

async function withFetch<T>(stub: () => Promise<unknown>, run: () => Promise<T>) {
  const real = globalThis.fetch;
  globalThis.fetch = stub as typeof fetch;
  try {
    return await run();
  } finally {
    globalThis.fetch = real;
  }
}

test('every data request needs a signed-in user', async () => {
  const { call } = createApp();
  const requests = [
    ['GET', '/api/dashboard'], ['GET', '/api/events'], ['GET', '/api/events/x'],
    ['GET', '/api/events/closing-soon'], ['GET', '/api/events/calendar'],
    ['POST', '/api/events'], ['PATCH', '/api/events/x'],
    ['GET', '/api/me/saved-events'], ['POST', '/api/me/saved-events'],
    ['PATCH', '/api/me/saved-events/x'], ['DELETE', '/api/me/saved-events/x'],
    ['GET', '/api/me/preferences'], ['PUT', '/api/me/preferences'],
    ['GET', '/api/notifications'], ['POST', '/api/notifications/all/read'],
    ['GET', '/api/sources'], ['POST', '/api/sources'], ['PATCH', '/api/sources/src_mymun'],
    ['POST', '/api/sources/src_mymun/sync'], ['GET', '/api/sync-runs'], ['GET', '/api/auth/me'],
  ];
  for (const [method, path] of requests) {
    const res = await call(method, path, { body: method === 'GET' ? undefined : {} });
    assert.equal(res.status, 401, `${method} ${path}`);
  }
});

test('forged, expired and logged-out sessions are refused', async () => {
  const { db, call, signUp } = createApp();
  assert.equal((await call('GET', '/api/events', { cookie: `session=${'a'.repeat(64)}` })).status, 401);

  const first = await signUp('one@example.test');
  assert.equal((await call('GET', '/api/auth/me', { cookie: first })).status, 200);
  assert.equal((await call('POST', '/api/auth/logout', { cookie: first })).status, 200);
  assert.equal((await call('GET', '/api/auth/me', { cookie: first })).status, 401);

  const second = await signUp('two@example.test');
  db.sqlite.prepare('UPDATE sessions SET expires_at = ?').run(day(-1));
  assert.equal((await call('GET', '/api/auth/me', { cookie: second })).status, 401);
});

test('accounts store only a salted hash of the password key', async () => {
  const { db, call } = createApp();
  const signup = await call('POST', '/api/auth/signup', {
    body: { name: 'Asha', email: 'Asha@Example.test', passwordKey: KEY },
  });
  assert.equal(signup.status, 201);
  assert.equal(signup.json.data.email, 'asha@example.test');
  assert.equal(signup.json.data.role, 'user');
  for (const flag of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/']) assert.match(signup.setCookie, new RegExp(flag));
  assert.ok(!JSON.stringify(db.sqlite.prepare('SELECT * FROM users').all()).includes(KEY));
  const token = signup.setCookie.match(/session=([^;]+)/)![1];
  assert.ok(!JSON.stringify(db.sqlite.prepare('SELECT * FROM sessions').all()).includes(token));

  // Two accounts with the same key must not store the same hash
  await call('POST', '/api/auth/signup', { body: { name: 'B', email: 'b@example.test', passwordKey: KEY } });
  const hashes = db.sqlite.prepare('SELECT password_hash FROM users').all().map((r: any) => r.password_hash);
  assert.equal(new Set(hashes).size, 2);

  const login = (passwordKey: string, email = 'asha@example.test') =>
    call('POST', '/api/auth/login', { body: { email, passwordKey } });
  assert.equal((await login(OTHER_KEY)).status, 401);
  assert.equal((await login(KEY, 'nobody@example.test')).status, 401);
  assert.equal((await login(KEY)).status, 200);
});

test('the server does no slow password work, so it fits the free plan', async () => {
  const { call } = createApp();
  const real = crypto.subtle.deriveBits;
  let slowCalls = 0;
  crypto.subtle.deriveBits = (...args: Parameters<typeof real>) => {
    slowCalls++;
    return real.apply(crypto.subtle, args);
  };
  try {
    const body = { name: 'A', email: 'a@example.test', passwordKey: KEY };
    assert.equal((await call('POST', '/api/auth/signup', { body })).status, 201);
    assert.equal((await call('POST', '/api/auth/login', { body })).status, 200);
  } finally {
    crypto.subtle.deriveBits = real;
  }
  assert.equal(slowCalls, 0);
});

test('sign-up rejects duplicates, raw passwords and bad input', async () => {
  const { call, signUp } = createApp();
  await signUp('taken@example.test');
  const signup = (body: unknown) => call('POST', '/api/auth/signup', { body });
  assert.equal((await signup({ name: 'B', email: 'TAKEN@example.test', passwordKey: KEY })).status, 409);
  assert.equal((await signup({ name: 'B', email: 'b@example.test', password: 'a long raw password' })).status, 400);
  assert.equal((await signup({ name: 'B', email: 'b@example.test', passwordKey: 'abc' })).status, 400);
  assert.equal((await signup({ name: 'B', email: 'not-an-email', passwordKey: KEY })).status, 400);
  assert.equal((await signup({ name: '', email: 'c@example.test', passwordKey: KEY })).status, 400);
  assert.equal((await signup('not json')).status, 400);
});

test('too many sign-in attempts are slowed down', async () => {
  const { call } = createApp({ allowAttempts: false });
  const body = { name: 'A', email: 'a@example.test', passwordKey: KEY };
  assert.equal((await call('POST', '/api/auth/login', { body })).status, 429);
  assert.equal((await call('POST', '/api/auth/signup', { body })).status, 429);
});

test('writes from another website are blocked', async () => {
  const { call, signUp } = createApp();
  const cookie = await signUp('a@example.test');
  const res = await call('PUT', '/api/me/preferences', { cookie, origin: 'https://evil.test', body: { theme: 'light' } });
  assert.equal(res.status, 403);
  const same = await call('PUT', '/api/me/preferences', { cookie, origin: 'https://app.test', body: { theme: 'light' } });
  assert.equal(same.status, 200);
});

test('only an administrator can change shared events and sources', async () => {
  const { call, signUp, createEvent } = createApp();
  const admin = await signUp('admin@example.test', { admin: true });
  const student = await signUp('student@example.test');
  const id = await createEvent(admin, { title: 'Real Event' });

  const blocked: [string, string][] = [
    ['POST', '/api/events'], ['PATCH', `/api/events/${id}`],
    ['POST', '/api/sources'], ['PATCH', '/api/sources/src_mymun'], ['POST', '/api/sources/src_mymun/sync'],
  ];
  for (const [method, path] of blocked) {
    const res = await call(method, path, { cookie: student, body: { title: 'Changed', name: 'x', url: 'https://x.test' } });
    assert.equal(res.status, 403, `${method} ${path}`);
  }
  assert.equal((await call('GET', `/api/events/${id}`, { cookie: student })).json.data.title, 'Real Event');
  assert.equal((await call('PATCH', `/api/events/${id}`, { cookie: admin, body: { title: 'Renamed' } })).status, 200);
});

test('saved events are private to each account', async () => {
  const { call, signUp, createEvent } = createApp();
  const admin = await signUp('admin@example.test', { admin: true });
  const alice = await signUp('alice@example.test');
  const bob = await signUp('bob@example.test');
  const eventId = await createEvent(admin, { registration_deadline: day(3) });

  const saved = await call('POST', '/api/me/saved-events', { cookie: alice, body: { event_id: eventId, personal_notes: 'alice only' } });
  assert.equal(saved.status, 201);
  const savedId = saved.json.data.id;

  assert.deepEqual((await call('GET', '/api/me/saved-events', { cookie: bob })).json.data, []);
  assert.equal((await call('GET', `/api/events/${eventId}`, { cookie: bob })).json.data.savedDetails, null);
  assert.equal((await call('GET', '/api/events', { cookie: bob })).json.data[0].saved_id, null);
  assert.equal((await call('GET', '/api/events?saved_only=true', { cookie: bob })).json.total, 0);
  assert.equal((await call('GET', '/api/events/closing-soon', { cookie: bob })).json.data[0].saved_id, null);
  assert.equal((await call('GET', '/api/dashboard', { cookie: bob })).json.data.savedEvents, 0);

  assert.equal((await call('PATCH', `/api/me/saved-events/${savedId}`, { cookie: bob, body: { personal_notes: 'hacked' } })).status, 404);
  assert.equal((await call('DELETE', `/api/me/saved-events/${savedId}`, { cookie: bob })).status, 404);
  const mine = (await call('GET', '/api/me/saved-events', { cookie: alice })).json.data;
  assert.equal(mine[0].personal_notes, 'alice only');

  assert.equal((await call('POST', '/api/me/saved-events', { cookie: bob, body: { event_id: eventId } })).status, 201);
  assert.equal((await call('GET', '/api/events?saved_only=true', { cookie: alice })).json.total, 1);
  assert.equal((await call('DELETE', `/api/me/saved-events/${savedId}`, { cookie: alice })).status, 200);
  assert.equal((await call('GET', '/api/me/saved-events', { cookie: bob })).json.data.length, 1);
});

test('each saved item carries its event, in the shape the screens read', async () => {
  const { call, signUp, createEvent } = createApp();
  const admin = await signUp('admin@example.test', { admin: true });
  const eventId = await createEvent(admin, { title: 'Shape Check', committees: ['UNSC'] });
  await call('POST', '/api/me/saved-events', { cookie: admin, body: { event_id: eventId } });

  const [item] = (await call('GET', '/api/me/saved-events', { cookie: admin })).json.data;
  assert.equal(item.event_id, eventId);
  assert.equal(item.event.id, eventId);
  assert.equal(item.event.title, 'Shape Check');
  assert.deepEqual(item.event.committees, ['UNSC']);
});

test('preferences come back as lists and belong to one account', async () => {
  const { call, signUp } = createApp();
  const alice = await signUp('alice@example.test');
  const bob = await signUp('bob@example.test');
  assert.deepEqual((await call('GET', '/api/me/preferences', { cookie: alice })).json.data.preferred_categories, []);

  await call('PUT', '/api/me/preferences', { cookie: alice, body: { preferred_categories: ['mun'], theme: 'light' } });
  const mine = (await call('GET', '/api/me/preferences', { cookie: alice })).json.data;
  assert.deepEqual(mine.preferred_categories, ['mun']);
  assert.equal(mine.theme, 'light');
  assert.deepEqual((await call('GET', '/api/me/preferences', { cookie: bob })).json.data.preferred_categories, []);
});

test('expired events are closed and leave the active list', async () => {
  const { call, signUp, createEvent } = createApp();
  const admin = await signUp('admin@example.test', { admin: true });
  const expired = await createEvent(admin, { title: 'Old', registration_status: 'open', registration_deadline: '2020-01-01T00:00:00Z' });
  const ended = await createEvent(admin, { title: 'Ended', registration_status: 'open', event_end_at: day(-2) });
  const live = await createEvent(admin, { title: 'Live', registration_status: 'open', registration_deadline: day(30) });
  const closedEarly = await createEvent(admin, { title: 'Closed early', registration_status: 'closed', registration_deadline: day(30) });
  const unknown = await createEvent(admin, { title: 'No dates' });

  const list = async (query: string) =>
    (await call('GET', `/api/events${query}`, { cookie: admin })).json.data.map((e: any) => e.id).sort();
  assert.deepEqual(await list('?scope=active'), [live, unknown].sort());
  assert.deepEqual(await list('?scope=archived'), [expired, ended, closedEarly].sort());

  const status = async (id: string) =>
    (await call('GET', `/api/events/${id}`, { cookie: admin })).json.data.registration_status;
  assert.equal(await status(expired), 'closed');
  assert.equal(await status(ended), 'completed');
  assert.equal(await status(closedEarly), 'closed');
  assert.equal(await status(unknown), 'upcoming_unverified');
  assert.equal((await call('GET', '/api/dashboard', { cookie: admin })).json.data.registrationOpen, 1);
});

test('calendar returns full events dated inside the range only', async () => {
  const { call, signUp, createEvent } = createApp();
  const admin = await signUp('admin@example.test', { admin: true });
  const inside = await createEvent(admin, { registration_deadline: '2031-03-10T00:00:00Z', registration_url: 'https://real.example.test/apply' });
  await createEvent(admin, { registration_deadline: '2031-05-10T00:00:00Z' });
  await createEvent(admin, { event_start_at: '2031-01-10T00:00:00Z' });

  const res = await call('GET', '/api/events/calendar?start=2031-03-01T00:00:00Z&end=2031-03-31T23:59:59Z', { cookie: admin });
  assert.deepEqual(res.json.data.map((e: any) => e.id), [inside]);
  assert.equal(res.json.data[0].registration_url, 'https://real.example.test/apply');
});

test('deadline alerts reach only the account that saved the event', async () => {
  const { env, call, signUp, createEvent } = createApp();
  const admin = await signUp('admin@example.test', { admin: true });
  const alice = await signUp('alice@example.test');
  const bob = await signUp('bob@example.test');
  const eventId = await createEvent(admin, { registration_deadline: day(2) });
  await call('POST', '/api/me/saved-events', { cookie: alice, body: { event_id: eventId } });

  await withFetch(async () => new Response('', { status: 503 }), () => worker.scheduled({ cron: 'test' } as any, env));

  const mine = (await call('GET', '/api/notifications', { cookie: alice })).json;
  assert.ok(mine.unreadCount > 0);
  assert.equal((await call('GET', '/api/notifications', { cookie: bob })).json.unreadCount, 0);

  await call('POST', '/api/notifications/all/read', { cookie: bob });
  assert.equal((await call('GET', '/api/notifications', { cookie: alice })).json.unreadCount, mine.unreadCount);
});

test('the timed job works through every active source, longest unchecked first', async () => {
  const { db, env } = createApp();
  const total = db.sqlite.prepare('SELECT COUNT(*) AS n FROM sources WHERE is_active = 1').get()!.n as number;
  const checked = () =>
    db.sqlite.prepare('SELECT COUNT(*) AS n FROM sources WHERE last_attempted_check IS NOT NULL').get()!.n;
  const run = () => withFetch(async () => new Response('<rss></rss>'), () => worker.scheduled({ cron: 'test' } as any, env));

  await run();
  assert.equal(checked(), 5);
  await run();
  assert.equal(checked(), 10);
  for (let i = 0; i < Math.ceil(total / 5); i++) await run();
  assert.equal(checked(), total);
});

test('a failed news feed creates no events and is recorded as failed', async () => {
  const { db, call, signUp } = createApp();
  const admin = await signUp('admin@example.test', { admin: true });
  const res = await withFetch(
    async () => { throw new Error('network down'); },
    () => call('POST', '/api/sources/src_mymun/sync', { cookie: admin }),
  );
  assert.equal(res.status, 502);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM events').get()!.n, 0);
  assert.equal(db.sqlite.prepare("SELECT health FROM sources WHERE id = 'src_mymun'").get()!.health, 'failed');
  assert.equal(db.sqlite.prepare('SELECT status FROM sync_runs').get()!.status, 'failed');
});

test('bad requests get a clean error without internal details', async () => {
  const { call, signUp } = createApp();
  const admin = await signUp('admin@example.test', { admin: true });
  assert.equal((await call('GET', '/api/events?page=abc&limit=abc', { cookie: admin })).status, 200);
  assert.equal((await call('POST', '/api/events', { cookie: admin, body: 'not json' })).status, 400);
  const failed = await call('POST', '/api/events', { cookie: admin, body: { title: 'x', mode: 'in-person' } });
  assert.equal(failed.status, 500);
  assert.ok(!JSON.stringify(failed.json).includes('constraint'));
  assert.equal((await call('GET', '/api/nothing-here', { cookie: admin })).status, 404);
});

test('the clean-up migration removes generated events and guessed dates', () => {
  const sqlite = new DatabaseSync(':memory:');
  applyMigrations(sqlite, name => name < '0003');
  const insert = sqlite.prepare(
    `INSERT INTO events (id, title, slug, registration_deadline, event_start_at, event_end_at, organizer, registration_status, data_confidence)
     VALUES (?, ?, ?, '2030-01-01', '2030-01-08', '2030-01-10', 'Circuit Host', 'open', 'high')`,
  );
  insert.run('ev_sync_src_mymun_1', 'Invented', 'invented');
  insert.run('ev_crawled_abc', 'Crawled', 'crawled');
  insert.run('manual-1', 'Manual', 'manual');
  applyMigrations(sqlite, name => name.startsWith('0003'));

  const rows = sqlite.prepare('SELECT * FROM events ORDER BY id').all() as any[];
  assert.deepEqual(rows.map(r => r.id), ['ev_crawled_abc', 'manual-1']);
  assert.equal(rows[0].registration_deadline, null);
  assert.equal(rows[0].event_start_at, null);
  assert.equal(rows[0].organizer, null);
  assert.equal(rows[0].registration_status, 'upcoming_unverified');
  assert.equal(rows[0].data_confidence, 'low');
  assert.equal(rows[1].event_start_at, '2030-01-08');
});

test('the accounts migration keeps the old ownerless saved list', () => {
  const sqlite = new DatabaseSync(':memory:');
  applyMigrations(sqlite, name => name < '0003');
  sqlite.exec(`
    INSERT INTO events (id, title, slug) VALUES ('manual-1', 'Manual', 'manual');
    INSERT INTO saved_events (id, event_id, personal_notes) VALUES ('s1', 'manual-1', 'keep me');
    INSERT INTO notifications (id, event_id, type, title, message) VALUES ('n1', 'manual-1', 't', 't', 'm');
  `);
  applyMigrations(sqlite, name => name >= '0003');

  assert.equal(sqlite.prepare('SELECT personal_notes FROM saved_events_legacy').get()!.personal_notes, 'keep me');
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM saved_events').get()!.n, 0);
  assert.equal(sqlite.prepare('SELECT user_id FROM notifications').get()!.user_id, null);
});
