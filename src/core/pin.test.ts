import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'vitest';
import { hashPin, isLegacyHash, lockoutAfter, matchesPin, newSalt } from './pin';

test('accepts only the PIN it was created from', async () => {
  const salt = newSalt();
  const hash = await hashPin('4821', salt, 1000);
  assert.equal(await matchesPin('4821', salt, hash), true);
  assert.equal(await matchesPin('4822', salt, hash), false);
  assert.equal(await matchesPin('4821', newSalt(), hash), false);
  assert.equal(await matchesPin('4821', salt, ''), false);
});

test('still opens locks created by 2.x', async () => {
  const hash = createHash('sha256').update('abc:1234').digest('hex');
  assert.equal(isLegacyHash(hash), true);
  assert.equal(await matchesPin('1234', 'abc', hash), true);
  assert.equal(await matchesPin('0000', 'abc', hash), false);
});

test('slows down guessing after five failures', () => {
  assert.equal(lockoutAfter(4), 0);
  assert.equal(lockoutAfter(5), 60_000);
  assert.equal(lockoutAfter(6), 300_000);
  assert.equal(lockoutAfter(50), 3_600_000);
});
