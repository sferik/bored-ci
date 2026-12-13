import { expect, test } from 'vitest';
import { spin } from './spin.js';

test('coupons takes about 2 seconds', () => {
  expect(spin(2000)).toBe(2000);
}, 32000);
