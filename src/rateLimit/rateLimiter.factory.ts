import { Redis } from '@upstash/redis';
import { upstashRedisClient } from '../clients';
import {
  IRateLimiter,
  IRateLimiterFactory,
  IRedisClient,
  RateLimitPolicy,
} from '../types';
import { UpstashRateLimiter } from './upstashRateLimiter';

export type { IRateLimiterFactory } from '../types';

export class RateLimiterFactory implements IRateLimiterFactory {
  constructor(private readonly redisClient: IRedisClient<Redis> = upstashRedisClient) {}

  public create(policy: RateLimitPolicy): IRateLimiter {
    return new UpstashRateLimiter(policy, this.redisClient);
  }
}

export const rateLimiterFactory: IRateLimiterFactory = new RateLimiterFactory();
