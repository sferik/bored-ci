import { expect, test } from 'vitest';
import { spin } from './spin.js';

test('payments takes about 20 seconds', () => {
  expect(spin(20000)).toBe(20000);
}, 50000);
