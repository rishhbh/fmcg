import { Router } from 'express';
import { BeatPlannerController } from '../controllers/beatPlanner.controller';
import {
  BeatRepository,
  OutletRepository,
  SalesRepRepository,
  VisitRepository,
} from '../repositories';
import { BeatPlannerService } from '../services/beatPlanner.service';
import { geoDistanceCalculator } from '../utils/haversine';

export function createRepRouter(): Router {
  const router = Router();

  const beatPlannerService = new BeatPlannerService(
    new SalesRepRepository(),
    new BeatRepository(),
    new OutletRepository(),
    new VisitRepository(),
    geoDistanceCalculator,
  );
  const beatPlannerController = new BeatPlannerController(beatPlannerService);

  router.get('/:repId/beat-plan', beatPlannerController.getBeatPlan);

  return router;
}
