import { NextFunction, Request, Response } from 'express';
import { BadRequestError } from '../errors/AppError';
import { IBeatPlannerService } from '../services/beatPlanner.service';
import { Coordinates, GeoDistanceCalculator } from '../utils/haversine';

export class BeatPlannerController {
  constructor(private readonly beatPlannerService: IBeatPlannerService) {}

  private parseOptionalStringQuery(value: unknown, fieldName: string): string | undefined {
    if (value === undefined) {
      return undefined;
    }
    if (typeof value !== 'string') {
      throw new BadRequestError(`Invalid ${fieldName} query parameter.`);
    }
    return value;
  }

  private parseOptionalCoordinates(rawLat: unknown, rawLng: unknown): Coordinates | undefined {
    const latStr = this.parseOptionalStringQuery(rawLat, 'lat');
    const lngStr = this.parseOptionalStringQuery(rawLng, 'lng');

    if (latStr === undefined && lngStr === undefined) {
      return undefined;
    }

    if (latStr === undefined || lngStr === undefined) {
      throw new BadRequestError('Both lat and lng query parameters must be provided together.');
    }

    if (latStr.trim() === '' || lngStr.trim() === '') {
      throw new BadRequestError('lat and lng query parameters cannot be empty.');
    }

    const lat = Number(latStr);
    const lng = Number(lngStr);

    if (!GeoDistanceCalculator.isValidCoordinates({ lat, lng })) {
      throw new BadRequestError(
        'Invalid lat or lng coordinates. Latitude must be -90..90 and longitude -180..180.',
      );
    }

    return { lat, lng };
  }

  public getBeatPlan = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const repId = String(req.params.repId);
      const date = this.parseOptionalStringQuery(req.query.date, 'date');
      const repLocation = this.parseOptionalCoordinates(req.query.lat, req.query.lng);

      const beatPlan = await this.beatPlannerService.getBeatPlan({
        repId,
        date,
        repLocation,
      });

      res.status(200).json(beatPlan);
    } catch (err) {
      next(err);
    }
  };
}
