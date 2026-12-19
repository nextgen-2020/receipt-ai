import { describe, expect, it } from 'vitest';
import { LoginRequestSchema, RegisterRequestSchema } from '../src/auth';

describe('RegisterRequestSchema', () => {
  it('trims and lowercases the email', () => {
    const r = RegisterRequestSchema.parse({
      email: '  Priya@Example.COM ',
      password: 'longenough',
    });
    expect(r.email).toBe('priya@example.com');
  });

  it('rejects a bad email', () => {
    expect(RegisterRequestSchema.safeParse({ email: 'nope', password: 'longenough' }).success).toBe(
      false,
    );
  });

  it('rejects a short password', () => {
    expect(RegisterRequestSchema.safeParse({ email: 'a@b.co', password: 'short' }).success).toBe(
      false,
    );
  });
});

describe('LoginRequestSchema', () => {
  it('accepts any non-empty password', () => {
    expect(LoginRequestSchema.safeParse({ email: 'a@b.co', password: 'x' }).success).toBe(true);
  });
});
