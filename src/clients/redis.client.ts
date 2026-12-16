import { Redis } from '@upstash/redis';
import env from '../config/env';
import { AppError } from '../errors/AppError';
import { IRedisClient, UpstashRedisClientConfig } from '../types';

export type { IRedisClient, UpstashRedisClientConfig } from '../types';

export class UpstashRedisClient implements IRedisClient<Redis> {
  private readonly url?: string;
  private readonly token?: string;
  private sdkClient?: Redis;

  constructor(config: UpstashRedisClientConfig = {}) {
    this.url = config.url !== undefined ? config.url : env.UPSTASH_REDIS_REST_URL;
    this.token = config.token !== undefined ? config.token : env.UPSTASH_REDIS_REST_TOKEN;
    this.sdkClient = config.sdkClient;
  }

  public isConfigured(): boolean {
    return Boolean(this.sdkClient || (this.url && this.token));
  }

  public getClient(): Redis {
    if (this.sdkClient) {
      return this.sdkClient;
    }

    if (!this.url || !this.token) {
      throw new AppError(
        'UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are not configured.',
        500,
        'REDIS_NOT_CONFIGURED',
      );
    }

    this.sdkClient = new Redis({
      url: this.url,
      token: this.token,
    });

    return this.sdkClient;
  }
}

export const upstashRedisClient = new UpstashRedisClient();

export default upstashRedisClient;
