import mongoose from 'mongoose';

const DEFAULT_MONGODB_URI = 'mongodb://127.0.0.1:27017/fmcg';

let listenersRegistered = false;

function registerConnectionListeners(): void {
  if (listenersRegistered) return;
  listenersRegistered = true;

  mongoose.connection.on('connected', () => {
    console.log('[db] Mongoose connected.');
  });

  mongoose.connection.on('error', (err) => {
    console.error('[db] Mongoose connection error:', err);
  });

  mongoose.connection.on('disconnected', () => {
    console.log('[db] Mongoose disconnected.');
  });
}

export async function connectDB(uri?: string): Promise<typeof mongoose> {
  const mongoUri = uri ?? process.env.MONGODB_URI ?? DEFAULT_MONGODB_URI;
  registerConnectionListeners();
  return mongoose.connect(mongoUri);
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
