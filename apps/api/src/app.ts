import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyServerOptions } from 'fastify';
import type { Db } from './db';
import { registerErrorHandler } from './errors';
import { authPlugin } from './plugins/auth';
import { authRoutes } from './routes/auth';
import { expenseRoutes } from './routes/expenses';
import { healthRoutes } from './routes/health';

declare module 'fastify' {
  interface FastifyInstance {
    db: Db;
  }
}

export interface AppDeps {
  db: Db;
  jwtSecret: string;
  jwtExpiresIn?: string;
}

/** Builds the app without listening, so tests can use app.inject(). */
export function buildApp(deps: AppDeps, opts: FastifyServerOptions = {}) {
  const app = Fastify(opts);
  app.decorate('db', deps.db);
  app.addHook('onClose', async () => {
    await deps.db.$disconnect();
  });

  registerErrorHandler(app);
  // Off by default; routes opt in with `config: { rateLimit: {...} }`.
  app.register(rateLimit, { global: false });
  app.register(authPlugin, { secret: deps.jwtSecret, expiresIn: deps.jwtExpiresIn ?? '7d' });

  app.register(healthRoutes);
  app.register(authRoutes);
  app.register(expenseRoutes);
  return app;
}
