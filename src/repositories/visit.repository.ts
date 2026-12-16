import { Types } from 'mongoose';
import { Visit } from '../models';

export interface IVisitRepository {
  findVisitedOutletIdsInRange(
    salesRepId: string,
    outletIds: string[],
    start: Date,
    end: Date,
  ): Promise<Set<string>>;
}

export class VisitRepository implements IVisitRepository {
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
