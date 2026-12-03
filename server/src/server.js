import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import { createApp } from './app.js';
import { startScheduler } from './jobs/scheduler.js';
import { getOrInitConfig } from './services/filterService.js';
import { logger } from './utils/logger.js';

async function bootstrap() {
  await connectDB();
  await getOrInitConfig();
  startScheduler();

  const app = createApp();
  app.listen(env.port, () => {
    logger.info(`Ozon Demand Tracker API listening on http://localhost:${env.port}`);
    logger.info(`Live Ozon adapter enabled: ${env.enableOzonLive} | Mock fallback: ${env.enableMockFallback}`);
  });
}

bootstrap().catch((err) => {
  logger.error('Failed to start server', { error: err.message });
  process.exit(1);
});
