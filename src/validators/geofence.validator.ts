import { BadRequestError } from '../errors/AppError';
import { Coordinates, GeoDistanceCalculator } from '../utils/haversine';

export interface GeofenceValidationResult {
  distanceMeters: number;
  withinRadius: boolean;
  maxRadiusMeters: number;
}

export class GeofenceValidator {
  private static readonly DEFAULT_MAX_RADIUS_METERS = 500;

  constructor(
    private readonly geoCalculator: GeoDistanceCalculator,
    private readonly maxRadiusMeters: number = GeofenceValidator.DEFAULT_MAX_RADIUS_METERS,
  ) {}

  public validateWithinRadius(current: Coordinates, target: Coordinates): GeofenceValidationResult {
    const distanceMeters = this.geoCalculator.calculateMeters(current, target);

    return {
      distanceMeters,
      withinRadius: distanceMeters <= this.maxRadiusMeters,
      maxRadiusMeters: this.maxRadiusMeters,
    };
  }

  public assertWithinRadius(current: Coordinates, target: Coordinates): number {
    const result = this.validateWithinRadius(current, target);

    if (!result.withinRadius) {
      throw new BadRequestError(
        `Check-in rejected: rep is ${result.distanceMeters}m away from the outlet, exceeding the ${result.maxRadiusMeters}m geofence limit.`,
        {
          distance_meters: result.distanceMeters,
          max_distance_meters: result.maxRadiusMeters,
        },
      );
    }

    return result.distanceMeters;
  }
}
