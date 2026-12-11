import Fastify, { type FastifyServerOptions } from 'fastify';
import type { Db } from './db';
import { healthRoutes } from './routes/health';

declare module 'fastify' {
  interface FastifyInstance {
    db: Db;
  }
}

export interface AppDeps {
  db: Db;
}

/** Builds the app without listening, so tests can use app.inject(). */
export function buildApp(deps: AppDeps, opts: FastifyServerOptions = {}) {
  const app = Fastify(opts);
  app.decorate('db', deps.db);
  app.addHook('onClose', async () => {
    await deps.db.$disconnect();
  });
  app.register(healthRoutes);
  return app;
}
