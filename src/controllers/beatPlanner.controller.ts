import { NextFunction, Request, Response } from 'express';
import { getValidatedData } from '../middleware/validate.middleware';
import { GetBeatPlanParams, GetBeatPlanQuery } from '../schemas';
import { IBeatPlannerService } from '../services/beatPlanner.service';

export class BeatPlannerController {
  constructor(private readonly beatPlannerService: IBeatPlannerService) {}

  public getBeatPlan = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { params, query } = getValidatedData<unknown, GetBeatPlanQuery, GetBeatPlanParams>(
        res,
      );

      const repLocation =
        query.lat !== undefined && query.lng !== undefined
          ? { lat: query.lat, lng: query.lng }
          : undefined;

      const beatPlan = await this.beatPlannerService.getBeatPlan({
        repId: params.repId,
        date: query.date,
        repLocation,
      });

      res.status(200).json(beatPlan);
    } catch (err) {
      next(err);
    }
  };
}
