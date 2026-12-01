import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pbkdf2Sync } from 'node:crypto';
import { derivePasswordKey } from '../src/services/passwordKey.ts';

test('the password key is PBKDF2-SHA256 with 600,000 rounds, salted by the email', async () => {
  const expected = pbkdf2Sync('correct horse battery', 'mun-debate-central:asha@example.test', 600_000, 32, 'sha256');
  assert.equal(await derivePasswordKey('correct horse battery', 'asha@example.test'), expected.toString('hex'));
});

test('the same person gets the same key however the email is typed', async () => {
  const key = await derivePasswordKey('correct horse battery', 'asha@example.test');
  assert.equal(await derivePasswordKey('correct horse battery', '  Asha@Example.TEST '), key);
  assert.notEqual(await derivePasswordKey('correct horse battery', 'other@example.test'), key);
  assert.notEqual(await derivePasswordKey('Correct horse battery', 'asha@example.test'), key);
});
