import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { TEST_JWT_SECRET } from './helpers';
import { createDb } from '../src/db';
import { loadEnv } from '../src/env';

const DB_URL = process.env.DATABASE_URL ?? '';

describe('GET /health', () => {
  it('returns ok when the database answers', async () => {
    const app = buildApp({ db: createDb(DB_URL), jwtSecret: TEST_JWT_SECRET });
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok', db: 'ok' });
    await app.close();
  });

  it('returns 503 when the database is down', async () => {
    // Port 1 never has a database on it.
    const app = buildApp({
      db: createDb('postgresql://nobody@127.0.0.1:1/none'),
      jwtSecret: TEST_JWT_SECRET,
    });
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual({ status: 'error', db: 'unreachable' });
    await app.close();
  });
});

describe('loadEnv', () => {
  const DATABASE_URL = 'postgresql://u@localhost:5432/db';
  const JWT_SECRET = TEST_JWT_SECRET;

  it('applies defaults', () => {
    expect(loadEnv({ DATABASE_URL, JWT_SECRET })).toMatchObject({
      PORT: 3000,
      NODE_ENV: 'development',
    });
  });

  it('rejects an invalid port', () => {
    expect(() => loadEnv({ DATABASE_URL, JWT_SECRET, PORT: 'abc' })).toThrow();
  });

  it('requires DATABASE_URL', () => {
    expect(() => loadEnv({})).toThrow();
  });
});

describe('loadEnv JWT_SECRET', () => {
  it('rejects a short secret', () => {
    expect(() =>
      loadEnv({ DATABASE_URL: 'postgresql://u@localhost:5432/db', JWT_SECRET: 'short' }),
    ).toThrow();
  });
});
