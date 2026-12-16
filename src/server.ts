import env from './config/env';
import { Server } from 'http';
import app from './app';
import { connectDB, disconnectDB } from './config/db';
import logger from './config/logger';

const SHUTDOWN_TIMEOUT_MS = 10_000;

let server: Server | null = null;
let isShuttingDown = false;

async function gracefulShutdown(signal: string, exitCode = 0): Promise<void> {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;

  logger.info({ signal }, 'Received shutdown signal. Starting graceful shutdown...');

  const forceExitTimer = setTimeout(() => {
    logger.error('Graceful shutdown timed out. Forcing exit.');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);
  forceExitTimer.unref();

  try {
    if (server?.listening) {
      await new Promise<void>((resolve, reject) => {
        server!.close((err) => (err ? reject(err) : resolve()));
      });
      logger.info('HTTP server closed.');
    }

    await disconnectDB();
    logger.info('Mongoose connection closed.');

    clearTimeout(forceExitTimer);
    process.exit(exitCode);
  } catch (err) {
    logger.error({ err }, 'Error during graceful shutdown.');
    clearTimeout(forceExitTimer);
    process.exit(1);
  }
}

process.on('SIGTERM', () => {
  void gracefulShutdown('SIGTERM', 0);
});

process.on('SIGINT', () => {
  void gracefulShutdown('SIGINT', 0);
});

process.on('unhandledRejection', (reason) => {
  logger.error({ err: reason }, 'Unhandled rejection.');
  void gracefulShutdown('unhandledRejection', 1);
});

process.on('uncaughtException', (err) => {
  logger.error({ err }, 'Uncaught exception.');
  void gracefulShutdown('uncaughtException', 1);
});

async function startServer(): Promise<void> {
  try {
    await connectDB();

    server = app.listen(env.PORT, () => {
      logger.info({ port: env.PORT }, 'Server listening.');
    });
  } catch (err) {
    logger.error({ err }, 'Failed to start server.');
    await disconnectDB().catch((closeErr) => {
      logger.error({ err: closeErr }, 'Failed to close Mongoose connection after startup error.');
    });
    process.exit(1);
  }
}

void startServer();
