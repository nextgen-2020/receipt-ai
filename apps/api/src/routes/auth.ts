import { hash, verify } from '@node-rs/argon2';
import {
  LoginRequestSchema,
  RegisterRequestSchema,
  type AuthResponse,
  type PublicUser,
} from '@receipt-ai/shared';
import type { FastifyPluginAsync } from 'fastify';
import { Prisma } from '../generated/prisma/client';

/** Slows down password guessing: at most 10 attempts per minute from one IP. */
const authRateLimit = { rateLimit: { max: 10, timeWindow: '1 minute' } };

/**
 * Checked when the email doesn't exist, so a wrong email takes as long as a
 * wrong password. Otherwise response time would reveal which emails have accounts.
 */
let dummyHash: Promise<string> | undefined;
const getDummyHash = () => (dummyHash ??= hash('not-a-real-password'));

const toPublic = (u: { id: string; email: string }): PublicUser => ({ id: u.id, email: u.email });

export const authRoutes: FastifyPluginAsync = async (app) => {
  app.post('/auth/register', { config: authRateLimit }, async (req, reply) => {
    const { email, password } = RegisterRequestSchema.parse(req.body);
    // Argon2id with the library's defaults (OWASP-recommended settings).
    const passwordHash = await hash(password);

    try {
      const user = await app.db.user.create({ data: { email, passwordHash } });
      const body: AuthResponse = { token: app.jwt.sign({ sub: user.id }), user: toPublic(user) };
      return reply.code(201).send(body);
    } catch (err) {
      // The unique index on email caught a duplicate, even if two sign-ups race.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        return reply
          .code(409)
          .send({ error: 'email_taken', message: 'An account with this email already exists' });
      }
      throw err;
    }
  });

  app.post('/auth/login', { config: authRateLimit }, async (req, reply) => {
    const { email, password } = LoginRequestSchema.parse(req.body);
    const user = await app.db.user.findUnique({ where: { email } });

    const ok = user
      ? await verify(user.passwordHash, password)
      : (await verify(await getDummyHash(), password), false);

    if (!user || !ok) {
      // Same message for "no such email" and "wrong password".
      return reply
        .code(401)
        .send({ error: 'invalid_credentials', message: 'Invalid email or password' });
    }
    const body: AuthResponse = { token: app.jwt.sign({ sub: user.id }), user: toPublic(user) };
    return body;
  });

  app.get('/me', { onRequest: [app.authenticate] }, async (req, reply) => {
    const user = await app.db.user.findUnique({ where: { id: req.user.sub } });
    if (!user) {
      // Valid token, but the account was deleted since.
      return reply.code(401).send({ error: 'unauthorized', message: 'Log in again' });
    }
    return toPublic(user);
  });
};
