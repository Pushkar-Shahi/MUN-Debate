// ============================================================
// Accounts and sessions
// ============================================================

import { errorResponse, jsonResponse, readBody } from './http.ts';

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
  createdAt: string;
}

export interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

const SESSION_SECONDS = 30 * 24 * 60 * 60;
// shortcut: 100,000 is the most the Workers runtime allows for PBKDF2; use a stronger scheme if it ever offers one.
const PBKDF2_ITERATIONS = 100_000;

const encoder = new TextEncoder();
const toHex = (bytes: Uint8Array) => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
const randomHex = (length: number) => toHex(crypto.getRandomValues(new Uint8Array(length)));
const sha256 = async (text: string) => toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(text))));

async function hashPassword(password: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt), iterations: PBKDF2_ITERATIONS }, key, 256,
  );
  return toHex(new Uint8Array(bits));
}

// Takes the same time wherever the two hashes first differ.
function sameHash(a: string, b: string): boolean {
  let difference = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

const sessionToken = (request: Request) =>
  request.headers.get('Cookie')?.match(/(?:^|;\s*)session=([a-f0-9]{64})/)?.[1];

function sessionCookie(request: Request, token: string, maxAge: number): string {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secure}`;
}

async function startSession(db: D1Database, request: Request, user: SessionUser, status: number): Promise<Response> {
  const token = randomHex(32);
  await db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
    .bind(await sha256(token), user.id, new Date(Date.now() + SESSION_SECONDS * 1000).toISOString())
    .run();
  const response = jsonResponse({ success: true, data: user }, status);
  response.headers.set('Set-Cookie', sessionCookie(request, token, SESSION_SECONDS));
  return response;
}

export async function getSessionUser(db: D1Database, request: Request): Promise<SessionUser | null> {
  const token = sessionToken(request);
  if (!token) return null;
  return db.prepare(
    `SELECT u.id, u.name, u.email, u.role, u.created_at AS createdAt
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ?`
  ).bind(await sha256(token), new Date().toISOString()).first<SessionUser>();
}

// Limits guesses per address and per account.
async function tooManyAttempts(limiter: RateLimiter, request: Request, email: string): Promise<boolean> {
  const address = request.headers.get('CF-Connecting-IP') || 'unknown';
  for (const key of [`ip:${address}`, `email:${email}`]) {
    if (!(await limiter.limit({ key })).success) return true;
  }
  return false;
}

async function readCredentials(request: Request) {
  const body = await readBody(request);
  return {
    name: typeof body?.name === 'string' ? body.name.trim() : '',
    email: typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '',
    password: typeof body?.password === 'string' ? body.password : '',
  };
}

const TOO_MANY = 'Too many attempts. Wait a minute and try again.';
const WRONG_LOGIN = 'Wrong email or password.';

export async function signup(db: D1Database, limiter: RateLimiter, request: Request): Promise<Response> {
  const { name, email, password } = await readCredentials(request);
  if (await tooManyAttempts(limiter, request, email)) return errorResponse(TOO_MANY, 429);
  if (!name || name.length > 100) return errorResponse('Enter your name (up to 100 characters).');
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return errorResponse('Enter a valid email address.');
  if (password.length < 8 || password.length > 128) return errorResponse('Use a password of 8 to 128 characters.');

  const salt = randomHex(16);
  const user: SessionUser = { id: crypto.randomUUID(), name, email, role: 'user', createdAt: new Date().toISOString() };
  // OR IGNORE: two sign-ups racing for one email cannot both succeed or crash.
  const result = await db.prepare(
    `INSERT OR IGNORE INTO users (id, name, email, password_hash, password_salt, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).bind(user.id, name, email, await hashPassword(password, salt), salt, user.createdAt).run();
  if (!result.meta.changes) return errorResponse('An account with this email already exists.', 409);

  return startSession(db, request, user, 201);
}

export async function login(db: D1Database, limiter: RateLimiter, request: Request): Promise<Response> {
  const { email, password } = await readCredentials(request);
  if (await tooManyAttempts(limiter, request, email)) return errorResponse(TOO_MANY, 429);
  if (!email || !password || password.length > 128) return errorResponse(WRONG_LOGIN, 401);

  const row = await db.prepare(
    `SELECT id, name, email, role, created_at AS createdAt, password_hash, password_salt
     FROM users WHERE email = ?`
  ).bind(email).first<SessionUser & { password_hash: string; password_salt: string }>();
  // Hash even for unknown emails, so response time does not reveal which accounts exist.
  const hash = await hashPassword(password, row?.password_salt ?? 'no-such-account');
  if (!row || !sameHash(hash, row.password_hash)) return errorResponse(WRONG_LOGIN, 401);

  const { password_hash: _hash, password_salt: _salt, ...user } = row;
  return startSession(db, request, user, 200);
}

export async function logout(db: D1Database, request: Request): Promise<Response> {
  const token = sessionToken(request);
  if (token) await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run();
  const response = jsonResponse({ success: true });
  response.headers.set('Set-Cookie', sessionCookie(request, '', 0));
  return response;
}

export async function deleteExpiredSessions(db: D1Database): Promise<void> {
  await db.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(new Date().toISOString()).run();
}
