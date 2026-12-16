import mongoose from 'mongoose';
import env from './env';
import logger from './logger';

let listenersRegistered = false;

function registerConnectionListeners(): void {
  if (listenersRegistered) return;
  listenersRegistered = true;

  mongoose.connection.on('error', (err) => {
    logger.error({ err }, 'Mongoose connection error.');
  });

  mongoose.connection.on('disconnected', () => {
    logger.info('Mongoose disconnected.');
  });
}

export async function connectDB(uri?: string): Promise<typeof mongoose> {
  const mongoUri = uri ?? env.MONGODB_URI;
  registerConnectionListeners();
  const conn = await mongoose.connect(mongoUri);
  logger.info(
    { host: conn.connection.host, name: conn.connection.name },
    'Mongoose connected.',
  );
  return conn;
}

export async function disconnectDB(): Promise<void> {
  if (mongoose.connection.readyState === 0) {
    return;
  }
  await mongoose.connection.close();
}

export function getDBStatus(): string {
  const states: Record<number, string> = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };
  return states[mongoose.connection.readyState] ?? 'unknown';
}
