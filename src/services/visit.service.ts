import { NotFoundError } from '../errors/AppError';
import {
  IOutletRepository,
  ISalesRepRepository,
  IVisitRepository,
  VisitRecord,
} from '../repositories';
import { GeofenceValidator } from '../validators/geofence.validator';

export interface CheckInInput {
  sales_rep_id: string;
  outlet_id: string;
  lat: number;
  lng: number;
}

export interface IVisitService {
  checkIn(input: CheckInInput): Promise<VisitRecord>;
}

export class VisitService implements IVisitService {
  constructor(
    private readonly salesRepRepository: ISalesRepRepository,
    private readonly outletRepository: IOutletRepository,
    private readonly visitRepository: IVisitRepository,
    private readonly geofenceValidator: GeofenceValidator,
  ) {}

  public async checkIn(input: CheckInInput): Promise<VisitRecord> {
    const rep = await this.salesRepRepository.findById(input.sales_rep_id);
    if (!rep) {
      throw new NotFoundError('Sales rep not found.');
    }

    const outlet = await this.outletRepository.findById(input.outlet_id);
    if (!outlet) {
      throw new NotFoundError('Outlet not found.');
    }

    const distanceMeters = this.geofenceValidator.assertWithinRadius(
      { lat: input.lat, lng: input.lng },
      { lat: outlet.lat, lng: outlet.lng },
    );

    return this.visitRepository.create({
      sales_rep_id: rep.id,
      outlet_id: outlet.id,
      lat: input.lat,
      lng: input.lng,
      distance_meters: distanceMeters,
    });
  }
}
