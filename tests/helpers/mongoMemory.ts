import { execFileSync } from 'child_process';
import fs from 'fs';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDB, disconnectDB } from '../../src/config/db';

export class InMemoryMongoHelper {
  private server: MongoMemoryServer | null = null;

  private getSystemBinaryVersion(binaryPath: string): string | undefined {
    try {
      const output = execFileSync(binaryPath, ['--version'], { encoding: 'utf8' });
      const match = output.match(/db version v(\d+\.\d+\.\d+)/);
      return match?.[1];
    } catch {
      return undefined;
    }
  }

  public async start(): Promise<void> {
    const systemBinaryPath = '/usr/bin/mongod';
    const hasSystemBinary = fs.existsSync(systemBinaryPath);
    const systemVersion = hasSystemBinary
      ? this.getSystemBinaryVersion(systemBinaryPath)
      : undefined;

    this.server = await MongoMemoryServer.create(
      hasSystemBinary
        ? {
            binary: {
              systemBinary: systemBinaryPath,
              ...(systemVersion ? { version: systemVersion } : {}),
            },
            instance: { storageEngine: 'wiredTiger' },
          }
        : undefined,
    );

    await connectDB(this.server.getUri());
  }

  public async clearCollections(): Promise<void> {
    const collections = mongoose.connection.collections;
    await Promise.all(
      Object.values(collections).map((collection) => collection.deleteMany({})),
    );
  }

  public async stop(): Promise<void> {
    await disconnectDB();
    if (this.server) {
      await this.server.stop();
      this.server = null;
    }
  }
}
