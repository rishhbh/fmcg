import { Router } from 'express';
import { createRepRouter } from './rep.routes';
import { createVisitRouter } from './visit.routes';

export function createV1Router(): Router {
  const router = Router();

  router.use('/reps', createRepRouter());
  router.use('/visits', createVisitRouter());

  return router;
}
