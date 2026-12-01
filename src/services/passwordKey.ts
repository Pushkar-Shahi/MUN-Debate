// The slow password work runs in the browser: the server's free plan allows only a few
// milliseconds per request. Only this key is sent, never the password itself.
// The email salts it, so one precomputed table cannot be reused across accounts.
// shortcut: someone targeting a known email could precompute guesses; fetch a random per-account
// salt before signing in if that ever matters.
const ITERATIONS = 600_000;

export async function derivePasswordKey(password: string, email: string): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error('Sign-in needs a secure (https) connection.');
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const salt = encoder.encode(`mun-debate-central:${email.trim().toLowerCase()}`);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERATIONS }, key, 256);
  return Array.from(new Uint8Array(bits), byte => byte.toString(16).padStart(2, '0')).join('');
}
