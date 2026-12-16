import { Redis } from '@upstash/redis';

export type RedisBackend = 'upstash' | 'self-hosted';

export interface IRedisClient<TClient = unknown> {
  isConfigured(): boolean;
  getClient(): TClient;
}

export interface UpstashRedisClientConfig {
  url?: string;
  token?: string;
  sdkClient?: Redis;
}
