import { buildApp } from './app';
import { createDb } from './db';
import { loadEnv } from './env';

async function main() {
  const env = loadEnv();
  const app = buildApp({ db: createDb(env.DATABASE_URL) }, { logger: { level: env.LOG_LEVEL } });

  // Ctrl+C or a deploy stop: finish open requests and close DB connections first.
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => {
      void app.close().then(() => process.exit(0));
    });
  }

  try {
    await app.listen({ port: env.PORT, host: env.HOST });
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

void main();
