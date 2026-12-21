import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { buildTestApp, uniqueEmail } from './helpers';

let app: ReturnType<typeof buildApp>;
const emails: string[] = [];

/** Signs up a fresh user and returns a helper that sends requests as them. */
async function newUser() {
  const email = uniqueEmail();
  emails.push(email);
  const res = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: { email, password: 'password123' },
    // Each user from a different IP, so the sign-up rate limit doesn't kick in.
    remoteAddress: `10.0.${emails.length >> 8}.${emails.length & 255}`,
  });
  const { token } = res.json();
  return (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object) =>
    app.inject({ method, url, payload, headers: { authorization: `Bearer ${token}` } });
}

const lunch = {
  amount: 450,
  currency: 'INR',
  merchant: 'Starbucks',
  date: '2026-12-01',
  category: 'Food & Dining',
};

beforeAll(() => {
  app = buildTestApp();
});

afterAll(async () => {
  // Deleting the users deletes their expenses too (ON DELETE CASCADE).
  await app.db.user.deleteMany({ where: { email: { in: emails } } });
  await app.close();
});

describe('POST /expenses', () => {
  it('creates an expense with defaults', async () => {
    const as = await newUser();
    const res = await as('POST', '/expenses', lunch);
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ ...lunch, source: 'manual', note: null });
  });

  it('keeps money exact', async () => {
    const as = await newUser();
    const res = await as('POST', '/expenses', { ...lunch, amount: 19.99 });
    expect(res.json().amount).toBe(19.99);
  });

  it.each([
    [{ amount: -5 }, 'Amount must be more than 0'],
    [{ amount: 1.005 }, 'Amount can have at most 2 decimal places'],
    [{ date: '2026-02-30' }, 'Date must be YYYY-MM-DD'],
    [{ currency: 'rupees' }, undefined],
    [{ category: 'Snacks' }, undefined],
  ])('rejects %o', async (bad, message) => {
    const as = await newUser();
    const res = await as('POST', '/expenses', { ...lunch, ...bad });
    expect(res.statusCode).toBe(400);
    if (message) expect(res.json().message).toBe(message);
  });

  it('requires login', async () => {
    const res = await app.inject({ method: 'POST', url: '/expenses', payload: lunch });
    expect(res.statusCode).toBe(401);
  });
});

describe('GET /expenses', () => {
  it('lists newest first and pages through with a cursor', async () => {
    const as = await newUser();
    for (const date of ['2026-12-01', '2026-12-03', '2026-12-02']) {
      await as('POST', '/expenses', { ...lunch, date });
    }

    const page1 = (await as('GET', '/expenses?limit=2')).json();
    expect(page1.items.map((e: { date: string }) => e.date)).toEqual(['2026-12-03', '2026-12-02']);
    expect(page1.nextCursor).toBeTruthy();

    const page2 = (await as('GET', `/expenses?limit=2&cursor=${page1.nextCursor}`)).json();
    expect(page2.items.map((e: { date: string }) => e.date)).toEqual(['2026-12-01']);
    expect(page2.nextCursor).toBeNull();
  });

  it('filters by date range and category', async () => {
    const as = await newUser();
    await as('POST', '/expenses', { ...lunch, date: '2026-11-15' });
    await as('POST', '/expenses', { ...lunch, date: '2026-12-05' });
    await as('POST', '/expenses', { ...lunch, date: '2026-12-06', category: 'Transport' });

    const dec = (await as('GET', '/expenses?from=2026-12-01&to=2026-12-31')).json();
    expect(dec.items).toHaveLength(2);

    const food = (await as('GET', '/expenses?category=Food%20%26%20Dining')).json();
    expect(food.items).toHaveLength(2);
  });
});

describe('GET, PATCH and DELETE /expenses/:id', () => {
  it('reads, edits and deletes your own expense', async () => {
    const as = await newUser();
    const { id } = (await as('POST', '/expenses', lunch)).json();

    expect((await as('GET', `/expenses/${id}`)).json().merchant).toBe('Starbucks');

    const edited = await as('PATCH', `/expenses/${id}`, { amount: 500, note: 'with dessert' });
    expect(edited.statusCode).toBe(200);
    expect(edited.json()).toMatchObject({
      amount: 500,
      note: 'with dessert',
      merchant: 'Starbucks',
    });

    expect((await as('DELETE', `/expenses/${id}`)).statusCode).toBe(204);
    expect((await as('GET', `/expenses/${id}`)).statusCode).toBe(404);
  });

  it('rejects an empty edit', async () => {
    const as = await newUser();
    const { id } = (await as('POST', '/expenses', lunch)).json();
    expect((await as('PATCH', `/expenses/${id}`, {})).statusCode).toBe(400);
  });

  it('returns 404 for an id that is not a valid uuid', async () => {
    const as = await newUser();
    expect((await as('GET', '/expenses/not-an-id')).statusCode).toBe(404);
  });
});

describe("other users' expenses", () => {
  it('are invisible and cannot be changed', async () => {
    const alice = await newUser();
    const bob = await newUser();
    const { id } = (await alice('POST', '/expenses', lunch)).json();

    expect((await bob('GET', `/expenses/${id}`)).statusCode).toBe(404);
    expect((await bob('PATCH', `/expenses/${id}`, { amount: 1 })).statusCode).toBe(404);
    expect((await bob('DELETE', `/expenses/${id}`)).statusCode).toBe(404);
    expect((await bob('GET', '/expenses')).json().items).toEqual([]);
    expect((await bob('GET', `/expenses?cursor=${id}`)).statusCode).toBe(400);

    // Still there, unchanged, for Alice.
    expect((await alice('GET', `/expenses/${id}`)).json().amount).toBe(450);
  });
});
