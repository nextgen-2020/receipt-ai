import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { buildTestApp, uniqueEmail } from './helpers';

const PASSWORD = 'correct horse battery';

let app: ReturnType<typeof buildApp>;
const createdEmails: string[] = [];

beforeAll(() => {
  app = buildTestApp();
});

afterAll(async () => {
  await app.db.user.deleteMany({ where: { email: { in: createdEmails } } });
  await app.close();
});

async function register(email = uniqueEmail(), password = PASSWORD) {
  createdEmails.push(email.trim().toLowerCase());
  return app.inject({ method: 'POST', url: '/auth/register', payload: { email, password } });
}

describe('POST /auth/register', () => {
  it('creates an account and returns a token', async () => {
    const email = uniqueEmail();
    const res = await register(email);
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.user.email).toBe(email);
    expect(typeof body.token).toBe('string');
  });

  it('never stores the plain password', async () => {
    const email = uniqueEmail();
    await register(email);
    const user = await app.db.user.findUniqueOrThrow({ where: { email } });
    expect(user.passwordHash).not.toContain(PASSWORD);
    expect(user.passwordHash).toMatch(/^\$argon2id\$/);
  });

  it('treats emails case-insensitively', async () => {
    const email = uniqueEmail();
    await register(email);
    const res = await register(email.toUpperCase());
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toBe('email_taken');
  });

  it('rejects a short password with a clear message', async () => {
    const res = await register(uniqueEmail(), 'short');
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({
      error: 'validation_error',
      message: 'Password must be at least 8 characters',
    });
  });

  it('does not return the password hash', async () => {
    const res = await register();
    expect(JSON.stringify(res.json())).not.toContain('argon2');
  });
});

describe('POST /auth/login', () => {
  const email = uniqueEmail();
  beforeAll(async () => {
    await register(email);
  });

  it('logs in with the right password', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email, password: PASSWORD },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().user.email).toBe(email);
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    const wrongPassword = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email, password: 'wrong password' },
    });
    const unknownEmail = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: uniqueEmail(), password: PASSWORD },
    });
    expect(wrongPassword.statusCode).toBe(401);
    expect(unknownEmail.statusCode).toBe(401);
    expect(wrongPassword.json()).toEqual(unknownEmail.json());
  });
});

describe('GET /me', () => {
  it('returns the logged-in user', async () => {
    const email = uniqueEmail();
    const { token } = (await register(email)).json();
    const res = await app.inject({
      method: 'GET',
      url: '/me',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().email).toBe(email);
  });

  it('rejects a request without a token', async () => {
    const res = await app.inject({ method: 'GET', url: '/me' });
    expect(res.statusCode).toBe(401);
  });

  it('rejects a tampered token', async () => {
    const { token } = (await register()).json();
    const res = await app.inject({
      method: 'GET',
      url: '/me',
      headers: { authorization: `Bearer ${token}x` },
    });
    expect(res.statusCode).toBe(401);
  });

  it('rejects a token signed with a different secret', async () => {
    const other = buildApp({ db: app.db, jwtSecret: 'a-completely-different-secret-32-chars!!' });
    await other.ready();
    const forged = other.jwt.sign({ sub: '00000000-0000-0000-0000-000000000000' });
    const res = await app.inject({
      method: 'GET',
      url: '/me',
      headers: { authorization: `Bearer ${forged}` },
    });
    expect(res.statusCode).toBe(401);
  });
});

describe('rate limiting', () => {
  it('blocks the 11th login attempt within a minute', async () => {
    const limited = buildTestApp();
    const attempt = () =>
      limited.inject({
        method: 'POST',
        url: '/auth/login',
        payload: { email: uniqueEmail(), password: 'guess' },
      });
    for (let i = 0; i < 10; i++) expect((await attempt()).statusCode).toBe(401);
    expect((await attempt()).statusCode).toBe(429);
    await limited.close();
  });
});
