import express from 'express';
import request from 'supertest';
import { UpstashRedisClient } from '../../src/clients';
import { RATE_LIMIT_POLICIES } from '../../src/config/rateLimits';
import { AppError, BusinessRuleError } from '../../src/errors/AppError';
import { rateLimit } from '../../src/middleware/rateLimit.middleware';
import { IRateLimiter, UpstashRateLimiter } from '../../src/rateLimit';
import {
    describe,
    it,
    expect,
} from '@jest/globals';

describe('Rate Limiting Architecture & Middleware (Unit)', () => {
  it('defines distinct per-endpoint policies with unique prefixes', () => {
    const policies = Object.values(RATE_LIMIT_POLICIES);
    const prefixes = policies.map((p) => p.prefix);

    expect(new Set(prefixes).size).toBe(policies.length);
    expect(RATE_LIMIT_POLICIES.parseOrderNote.maxRequests).toBeLessThan(
      RATE_LIMIT_POLICIES.createOrder.maxRequests,
    );
    expect(RATE_LIMIT_POLICIES.createOrder.maxRequests).toBeLessThan(
      RATE_LIMIT_POLICIES.visitCheckIn.maxRequests,
    );
    expect(RATE_LIMIT_POLICIES.visitCheckIn.maxRequests).toBeLessThan(
      RATE_LIMIT_POLICIES.beatPlan.maxRequests,
    );
  });

  it('keeps UpstashRedisClient unconfigured when env credentials are absent', () => {
    const client = new UpstashRedisClient({ url: '', token: '' });
    expect(client.isConfigured()).toBe(false);
    expect(() => client.getClient()).toThrow(AppError);
  });

  it('fails open in UpstashRateLimiter when Redis client is not configured', async () => {
    const unconfiguredRedis = new UpstashRedisClient({ url: '', token: '' });
    const limiter = new UpstashRateLimiter(RATE_LIMIT_POLICIES.createOrder, unconfiguredRedis);

    const res = await limiter.consume('127.0.0.1');
    expect(res.success).toBe(true);
    expect(res.limit).toBe(RATE_LIMIT_POLICIES.createOrder.maxRequests);
  });

  it('delegates limit checks to Upstash Ratelimit when configured', async () => {
    const mockRatelimit = {
      limit: jest.fn().mockResolvedValue({
        success: true,
        limit: 10,
        remaining: 9,
        reset: Date.now() + 60_000,
        pending: Promise.resolve(),
      }),
    };

    const limiter = new UpstashRateLimiter(
      RATE_LIMIT_POLICIES.parseOrderNote,
      new UpstashRedisClient({ url: 'https://example.upstash.io', token: 'test-token' }),
      mockRatelimit,
    );

    const res = await limiter.consume('10.0.0.5');
    expect(mockRatelimit.limit).toHaveBeenCalledWith('10.0.0.5');
    expect(res.success).toBe(true);
    expect(res.limit).toBe(10);
    expect(res.remaining).toBe(9);
  });

  it('sets rate-limit headers and returns 429 RATE_LIMIT_EXCEEDED once limit is exceeded', async () => {
    let calls = 0;
    const mockLimiter: IRateLimiter = {
      consume: jest.fn().mockImplementation(async () => {
        calls += 1;
        if (calls <= 2) {
          return {
            success: true,
            limit: 2,
            remaining: 2 - calls,
            reset: Date.now() + 30_000,
          };
        }
        return {
          success: false,
          limit: 2,
          remaining: 0,
          reset: Date.now() + 30_000,
        };
      }),
    };

    const testApp = express();
    testApp.get('/limited', rateLimit(mockLimiter), (_req, res) => {
      res.status(200).json({ ok: true });
    });
    testApp.use(
      (
        err: Error,
        _req: express.Request,
        res: express.Response,
        _next: express.NextFunction,
      ) => {
        if (err instanceof BusinessRuleError) {
          res.status(err.statusCode).json({ error: err.code, message: err.message });
          return;
        }
        res.status(500).json({ error: 'Internal Server Error' });
      },
    );

    const r1 = await request(testApp).get('/limited');
    expect(r1.status).toBe(200);
    expect(r1.headers['x-ratelimit-limit']).toBe('2');
    expect(r1.headers['x-ratelimit-remaining']).toBe('1');

    const r2 = await request(testApp).get('/limited');
    expect(r2.status).toBe(200);
    expect(r2.headers['x-ratelimit-remaining']).toBe('0');

    const r3 = await request(testApp).get('/limited');
    expect(r3.status).toBe(429);
    expect(r3.body.error).toBe('RATE_LIMIT_EXCEEDED');
    expect(r3.headers['retry-after']).toBeDefined();
  });

  it('fails open when the underlying rate limiter throws a transient error', async () => {
    const failingLimiter: IRateLimiter = {
      consume: jest.fn().mockRejectedValue(new Error('Redis timeout')),
    };

    const testApp = express();
    testApp.get('/resilient', rateLimit(failingLimiter), (_req, res) => {
      res.status(200).json({ ok: true });
    });

    const res = await request(testApp).get('/resilient');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });
});
