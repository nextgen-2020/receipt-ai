import { randomUUID } from 'node:crypto';
import { buildApp } from '../src/app';
import { createDb } from '../src/db';

export const TEST_JWT_SECRET = 'test-secret-that-is-at-least-32-characters-long';

export function buildTestApp() {
  return buildApp({ db: createDb(process.env.DATABASE_URL ?? ''), jwtSecret: TEST_JWT_SECRET });
}

/** A fresh email per test, so tests never collide with each other or old data. */
export const uniqueEmail = () => `test-${randomUUID()}@example.com`;
