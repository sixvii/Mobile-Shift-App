import { buildApp } from './app.ts';
import { config } from './config.ts';

const app = buildApp();

await app.listen({ host: config.HOST, port: config.PORT });
app.log.info({
  host: config.HOST,
  port: config.PORT,
  databaseConfigured: Boolean(config.DATABASE_URL),
  googleAuthConfigured: config.googleClientIds.length > 0,
  corsOrigins: config.corsOrigins,
}, 'Shiftly API is listening');

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void app.close().catch((error: unknown) => {
      app.log.error({ err: error, signal }, 'Failed to shut down cleanly');
      process.exitCode = 1;
    });
  });
}
