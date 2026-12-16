import { NextFunction, Request, Response } from 'express';
import { getValidatedData } from '../middleware/validate.middleware';
import { CheckInBody } from '../schemas';
import { IVisitService } from '../services/visit.service';

export class VisitController {
  constructor(private readonly visitService: IVisitService) {}

  public checkIn = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { body } = getValidatedData<CheckInBody>(res);

      const visit = await this.visitService.checkIn({
        sales_rep_id: body.sales_rep_id,
        outlet_id: body.outlet_id,
        lat: body.lat,
        lng: body.lng,
      });

      res.status(201).json(visit);
    } catch (err) {
      next(err);
    }
  };
}
