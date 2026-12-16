import { Router } from 'express';
import { VisitController } from '../controllers/visit.controller';
import { rateLimiters } from '../config/rateLimits';
import { rateLimit } from '../middleware/rateLimit.middleware';
import { validateRequest } from '../middleware/validate.middleware';
import {
  OutletRepository,
  SalesRepRepository,
  VisitRepository,
} from '../repositories';
import { checkInSchema } from '../schemas';
import { VisitService } from '../services/visit.service';
import { geoDistanceCalculator } from '../utils/haversine';
import { GeofenceValidator } from '../validators/geofence.validator';

export function createVisitRouter(): Router {
  const router = Router();

  const visitService = new VisitService(
    new SalesRepRepository(),
    new OutletRepository(),
    new VisitRepository(),
    new GeofenceValidator(geoDistanceCalculator),
  );
  const visitController = new VisitController(visitService);

  router.post(
    '/check-in',
    rateLimit(rateLimiters.visitCheckIn),
    validateRequest(checkInSchema),
    visitController.checkIn,
  );

  return router;
}
