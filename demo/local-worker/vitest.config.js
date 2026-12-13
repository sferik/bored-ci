import { defineConfig } from 'vitest/config';

// Each batch runs its files one after the other, so that a file's time is its own.
export default defineConfig({ test: { fileParallelism: false } });
