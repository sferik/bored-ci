import { expect, test } from 'vitest';
import { spin } from './spin.js';

test('checkout takes about 8 seconds', () => {
  expect(spin(8000)).toBe(8000);
}, 38000);
