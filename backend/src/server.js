import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { startScheduler, stopScheduler } from './jobs/scheduler.js';
import { logger } from './utils/logger.js';
import app from './app.js';

async function bootstrap() {
  await connectDB();
  startScheduler();

  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, 'JanDrishti AI Backend listening');
  });

  const shutdown = async (signal) => {
    logger.info({ signal }, 'Graceful shutdown initiated');
    stopScheduler();
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  logger.error({ err }, 'Failed to start server');
  process.exit(1);
});

