import assert from 'node:assert/strict';
import test from 'node:test';
import { enrollmentFor, formatsByMode } from '../public/formats.js';

test('independent meeting formats round-trip existing enrollment modes', () => {
  const placeId = 2267057;
  assert.deepEqual(enrollmentFor(['online'], placeId), { mode: 'online' });
  assert.deepEqual(enrollmentFor(['in_person'], placeId), { mode: 'in_person', placeId });
  assert.deepEqual(enrollmentFor(['in_person', 'online'], placeId), { mode: 'open', placeId });
  for (const [mode, formats] of Object.entries(formatsByMode)) {
    assert.equal(enrollmentFor(formats, placeId).mode, mode);
  }
});

test('unsupported choices and in-person enrollment without a city cannot be submitted', () => {
  assert.equal(enrollmentFor([], 2267057), null);
  assert.equal(enrollmentFor(['other'], 2267057), null);
  assert.equal(enrollmentFor(['in_person'], null), null);
  assert.equal(enrollmentFor(['online', 'in_person'], null), null);
});
