import { rateLimiterFactory } from '../rateLimit';
import {
  EndpointRateLimitKey,
  RateLimitPoliciesMap,
  RateLimitersMap,
} from '../types';

export type { EndpointRateLimitKey, RateLimitPoliciesMap, RateLimitersMap } from '../types';

export const RATE_LIMIT_POLICIES: RateLimitPoliciesMap = {
  health: {
    name: 'health',
    maxRequests: 120,
    window: '1 m',
    prefix: 'fmcg:rl:health',
    algorithm: 'slidingWindow',
  },
  beatPlan: {
    name: 'beatPlan',
    maxRequests: 60,
    window: '1 m',
    prefix: 'fmcg:rl:beat-plan',
    algorithm: 'slidingWindow',
  },
  visitCheckIn: {
    name: 'visitCheckIn',
    maxRequests: 30,
    window: '1 m',
    prefix: 'fmcg:rl:visit-checkin',
    algorithm: 'slidingWindow',
  },
  createOrder: {
    name: 'createOrder',
    maxRequests: 20,
    window: '1 m',
    prefix: 'fmcg:rl:orders-create',
    algorithm: 'slidingWindow',
  },
  parseOrderNote: {
    name: 'parseOrderNote',
    maxRequests: 10,
    window: '1 m',
    prefix: 'fmcg:rl:orders-parse-note',
    algorithm: 'slidingWindow',
  },
};

export const rateLimiters: RateLimitersMap = {
  health: rateLimiterFactory.create(RATE_LIMIT_POLICIES.health),
  beatPlan: rateLimiterFactory.create(RATE_LIMIT_POLICIES.beatPlan),
  visitCheckIn: rateLimiterFactory.create(RATE_LIMIT_POLICIES.visitCheckIn),
  createOrder: rateLimiterFactory.create(RATE_LIMIT_POLICIES.createOrder),
  parseOrderNote: rateLimiterFactory.create(RATE_LIMIT_POLICIES.parseOrderNote),
};
