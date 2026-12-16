import 'dotenv/config';
import { Server } from 'http';
import app from './app';
import { connectDB, disconnectDB } from './config/db';

const PORT = Number(process.env.PORT) || 3000;
const SHUTDOWN_TIMEOUT_MS = 10_000;

let server: Server | null = null;
let isShuttingDown = false;

async function gracefulShutdown(signal: string, exitCode = 0): Promise<void> {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;

  console.log(`[server] Received ${signal}. Starting graceful shutdown...`);

  const forceExitTimer = setTimeout(() => {
    console.error('[server] Graceful shutdown timed out. Forcing exit.');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);
  forceExitTimer.unref();

  try {
    if (server?.listening) {
      await new Promise<void>((resolve, reject) => {
        server!.close((err) => (err ? reject(err) : resolve()));
      });
      console.log('[server] HTTP server closed.');
    }

    await disconnectDB();
    console.log('[db] Mongoose connection closed.');

    clearTimeout(forceExitTimer);
    process.exit(exitCode);
  } catch (err) {
    console.error('[server] Error during graceful shutdown:', err);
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
  console.error('[server] Unhandled rejection:', reason);
  void gracefulShutdown('unhandledRejection', 1);
});

process.on('uncaughtException', (err) => {
  console.error('[server] Uncaught exception:', err);
  void gracefulShutdown('uncaughtException', 1);
});

async function startServer(): Promise<void> {
  try {
    await connectDB();

    server = app.listen(PORT, () => {
      console.log(`[server] Listening on port ${PORT}`);
    });
  } catch (err) {
    console.error('[server] Failed to start:', err);
    await disconnectDB().catch((closeErr) => {
      console.error('[db] Failed to close Mongoose connection after startup error:', closeErr);
    });
    process.exit(1);
  }
}

void startServer();
