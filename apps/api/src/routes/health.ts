import type { FastifyPluginAsync } from 'fastify';

export const healthRoutes: FastifyPluginAsync = async (app) => {
  /** Says "ok" only if the database answers too, so a broken DB shows up here. */
  app.get('/health', async (req, reply) => {
    try {
      await app.db.$queryRaw`SELECT 1`;
      return { status: 'ok' as const, db: 'ok' as const };
    } catch (err) {
      req.log.error({ err }, 'health check: database unreachable');
      return reply.code(503).send({ status: 'error' as const, db: 'unreachable' as const });
    }
  });
};
