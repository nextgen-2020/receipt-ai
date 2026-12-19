import jwt from '@fastify/jwt';
import type { FastifyReply, FastifyRequest } from 'fastify';
import fp from 'fastify-plugin';

declare module '@fastify/jwt' {
  interface FastifyJWT {
    /** What goes inside a token: just the user's id ("subject"). */
    payload: { sub: string };
    user: { sub: string };
  }
}

declare module 'fastify' {
  interface FastifyInstance {
    /** Put on a route as `onRequest: [app.authenticate]` to require a logged-in user. */
    authenticate: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

export interface AuthOptions {
  secret: string;
  expiresIn: string;
}

export const authPlugin = fp<AuthOptions>(async (app, opts) => {
  await app.register(jwt, { secret: opts.secret, sign: { expiresIn: opts.expiresIn } });

  app.decorate('authenticate', async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      await req.jwtVerify();
    } catch {
      // Missing, expired or tampered token: same answer, no details.
      return reply.code(401).send({ error: 'unauthorized', message: 'Log in again' });
    }
  });
});
