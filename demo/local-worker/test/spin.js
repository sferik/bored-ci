import { performance } from 'node:perf_hooks';

// Keeps the process busy for the given milliseconds, like a slow test, and returns them.
export function spin(milliseconds) {
  const end = performance.now() + milliseconds;
  while (performance.now() < end) {
    // Busy on purpose.
  }
  return milliseconds;
}
