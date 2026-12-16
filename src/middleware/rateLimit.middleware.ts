import { NextFunction, Request, RequestHandler, Response } from 'express';
import logger from '../config/logger';
import { BusinessRuleError } from '../errors/AppError';
import {
  IRateLimiter,
  RateLimitErrorDetails,
  RateLimitHeaders,
  RateLimitKeyExtractor,
  RateLimitResult,
} from '../types';

export type { RateLimitKeyExtractor } from '../types';

const RATE_LIMIT_HEADERS: RateLimitHeaders = {
  limit: 'X-RateLimit-Limit',
  remaining: 'X-RateLimit-Remaining',
  reset: 'X-RateLimit-Reset',
  retryAfter: 'Retry-After',
};

export class RateLimitMiddleware {
  private static defaultKeyExtractor(req: Request): string {
    return req.ip || req.socket.remoteAddress || 'unknown';
  }

  public static create(
    limiter: IRateLimiter,
    keyExtractor: RateLimitKeyExtractor = RateLimitMiddleware.defaultKeyExtractor,
  ): RequestHandler {
    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const identifier: string = keyExtractor(req);

        let result: RateLimitResult;
        try {
          result = await limiter.consume(identifier);
        } catch (err) {
          logger.error({ err, identifier }, 'Rate limiter check failed; allowing request.');
          next();
          return;
        }

        res.setHeader(RATE_LIMIT_HEADERS.limit, String(result.limit));
        res.setHeader(RATE_LIMIT_HEADERS.remaining, String(result.remaining));
        res.setHeader(RATE_LIMIT_HEADERS.reset, String(result.reset));

        if (!result.success) {
          const retryAfterSeconds = Math.max(1, Math.ceil((result.reset - Date.now()) / 1000));
          res.setHeader(RATE_LIMIT_HEADERS.retryAfter, String(retryAfterSeconds));
          const details: RateLimitErrorDetails = {
            limit: result.limit,
            remaining: result.remaining,
            reset: result.reset,
          };
          throw new BusinessRuleError(
            'RATE_LIMIT_EXCEEDED',
            'Too many requests. Please try again later.',
            429,
            details,
          );
        }

        next();
      } catch (err) {
        next(err);
      }
    };
  }
}

export const rateLimit = RateLimitMiddleware.create;
