import { Router } from 'express';
import { createOrderRouter } from './order.routes';
import { createRepRouter } from './rep.routes';
import { createVisitRouter } from './visit.routes';

export function createV1Router(): Router {
  const router = Router();

  router.use('/reps', createRepRouter());
  router.use('/visits', createVisitRouter());
  router.use('/orders', createOrderRouter());

  return router;
}
