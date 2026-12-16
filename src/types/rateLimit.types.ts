import { Request } from 'express';

export type RateLimitUnit = 'ms' | 's' | 'm' | 'h' | 'd' | 'w';

export type RateLimitWindow = `${number} ${RateLimitUnit}` | `${number}${RateLimitUnit}`;

export type RateLimitAlgorithm = 'slidingWindow' | 'fixedWindow';

export type EndpointRateLimitKey =
  | 'health'
  | 'beatPlan'
  | 'visitCheckIn'
  | 'createOrder'
  | 'parseOrderNote';

export interface RateLimitPolicy {
  name: EndpointRateLimitKey | string;
  maxRequests: number;
  window: RateLimitWindow;
  prefix: string;
  algorithm?: RateLimitAlgorithm;
}

export type RateLimitPoliciesMap = Record<EndpointRateLimitKey, RateLimitPolicy>;

export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  reset: number;
}

export interface RateLimitErrorDetails {
  limit: number;
  remaining: number;
  reset: number;
}

export interface RateLimitHeaders {
  limit: 'X-RateLimit-Limit';
  remaining: 'X-RateLimit-Remaining';
  reset: 'X-RateLimit-Reset';
  retryAfter: 'Retry-After';
}

export interface IRateLimiter {
  consume(identifier: string): Promise<RateLimitResult>;
}

export interface IRateLimiterFactory {
  create(policy: RateLimitPolicy): IRateLimiter;
}

export type RateLimitersMap = Record<EndpointRateLimitKey, IRateLimiter>;

export type RateLimitKeyExtractor = (req: Request) => string;

export interface RatelimitNativeResponse {
  success: boolean;
  limit: number;
  remaining: number;
  reset: number;
  pending?: Promise<unknown>;
}

export interface RatelimitLike {
  limit(identifier: string): Promise<RatelimitNativeResponse>;
}
