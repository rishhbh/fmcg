import { Types } from 'mongoose';
import { Visit } from '../models';

export interface CreateVisitInput {
  sales_rep_id: string;
  outlet_id: string;
  lat: number;
  lng: number;
  distance_meters: number;
}

export interface VisitRecord {
  id: string;
  sales_rep_id: string;
  outlet_id: string;
  lat: number;
  lng: number;
  distance_meters: number;
  checked_in_at: Date;
}

export interface IVisitRepository {
  create(input: CreateVisitInput): Promise<VisitRecord>;
  findVisitedOutletIdsInRange(
    salesRepId: string,
    outletIds: string[],
    start: Date,
    end: Date,
  ): Promise<Set<string>>;
}

export class VisitRepository implements IVisitRepository {
  public async create(input: CreateVisitInput): Promise<VisitRecord> {
    const doc = await Visit.create({
      sales_rep_id: new Types.ObjectId(input.sales_rep_id),
      outlet_id: new Types.ObjectId(input.outlet_id),
      lat: input.lat,
      lng: input.lng,
      distance_meters: input.distance_meters,
    });

    return {
      id: doc._id.toString(),
      sales_rep_id: doc.sales_rep_id.toString(),
      outlet_id: doc.outlet_id.toString(),
      lat: doc.lat,
      lng: doc.lng,
      distance_meters: doc.distance_meters,
      checked_in_at: doc.checked_in_at,
    };
  }

  public async findVisitedOutletIdsInRange(
    salesRepId: string,
    outletIds: string[],
    start: Date,
    end: Date,
  ): Promise<Set<string>> {
    if (!Types.ObjectId.isValid(salesRepId) || outletIds.length === 0) {
      return new Set();
    }

    const validOutletObjectIds = outletIds
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id));

    if (validOutletObjectIds.length === 0) {
      return new Set();
    }

    const visitedOutletIds = await Visit.distinct('outlet_id', {
      sales_rep_id: new Types.ObjectId(salesRepId),
      outlet_id: { $in: validOutletObjectIds },
      checked_in_at: { $gte: start, $lte: end },
    });

    return new Set(visitedOutletIds.map((id) => id.toString()));
  }
}
