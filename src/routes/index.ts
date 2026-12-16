import { Router } from 'express';
import { createRepRouter } from './rep.routes';

export function createV1Router(): Router {
  const router = Router();

  router.use('/reps', createRepRouter());

  return router;
}
