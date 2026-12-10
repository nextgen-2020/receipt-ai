import Fastify, { type FastifyServerOptions } from 'fastify';
import { healthRoutes } from './routes/health';

/** Builds the app without listening, so tests can use app.inject(). */
export function buildApp(opts: FastifyServerOptions = {}) {
  const app = Fastify(opts);
  app.register(healthRoutes);
  return app;
}
