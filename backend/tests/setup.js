import { beforeEach, afterEach, vi } from 'vitest';

beforeEach(() => {
  // Supertest uses local node:http; accidental external SDK fetches are forbidden.
  vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('External fetch is disabled in automated tests.'))));
});
afterEach(() => vi.unstubAllGlobals());
