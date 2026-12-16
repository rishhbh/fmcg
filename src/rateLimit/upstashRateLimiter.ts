import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import logger from '../config/logger';
import {
  IRateLimiter,
  IRedisClient,
  RatelimitLike,
  RatelimitNativeResponse,
  RateLimitPolicy,
  RateLimitResult,
} from '../types';

export type { RatelimitLike } from '../types';

export class UpstashRateLimiter implements IRateLimiter {
  private ratelimit?: RatelimitLike;
  private warnedUnconfigured = false;

  constructor(
    private readonly policy: RateLimitPolicy,
    private readonly redisClient: IRedisClient<Redis>,
    ratelimitInstance?: RatelimitLike,
  ) {
    this.ratelimit = ratelimitInstance;
  }

  private createNativeLimiter() {
    if (this.policy.algorithm === 'fixedWindow') {
      return Ratelimit.fixedWindow(this.policy.maxRequests, this.policy.window);
    }
    return Ratelimit.slidingWindow(this.policy.maxRequests, this.policy.window);
  }

  private getLimiter(): RatelimitLike | null {
    if (this.ratelimit) {
      return this.ratelimit;
    }

    if (!this.redisClient.isConfigured()) {
      if (!this.warnedUnconfigured) {
        this.warnedUnconfigured = true;
        logger.debug(
          { policy: this.policy.name },
          'Upstash Redis not configured; skipping rate limiting.',
        );
      }
      return null;
    }

    this.ratelimit = new Ratelimit({
      redis: this.redisClient.getClient(),
      limiter: this.createNativeLimiter(),
      prefix: this.policy.prefix,
      analytics: false,
    });

    return this.ratelimit;
  }

  public async consume(identifier: string): Promise<RateLimitResult> {
    const limiter = this.getLimiter();
    if (!limiter) {
      return {
        success: true,
        limit: this.policy.maxRequests,
        remaining: this.policy.maxRequests,
        reset: Date.now(),
      };
    }

    const result: RatelimitNativeResponse = await limiter.limit(identifier);
    if (result.pending) {
      void result.pending.catch(() => undefined);
    }

    return {
      success: result.success,
      limit: result.limit,
      remaining: result.remaining,
      reset: result.reset,
    };
  }
}
