import { Types } from 'mongoose';
import { Beat, DayOfWeek } from '../models';

export interface BeatRecord {
  id: string;
  name: string;
  sales_rep_id: string;
  day_of_week: DayOfWeek;
}

export interface IBeatRepository {
  findByRepAndDay(salesRepId: string, dayOfWeek: DayOfWeek): Promise<BeatRecord | null>;
}

export class BeatRepository implements IBeatRepository {
  public async findByRepAndDay(
    salesRepId: string,
    dayOfWeek: DayOfWeek,
  ): Promise<BeatRecord | null> {
    if (!Types.ObjectId.isValid(salesRepId)) {
      return null;
    }

    const doc = await Beat.findOne({
      sales_rep_id: new Types.ObjectId(salesRepId),
      day_of_week: dayOfWeek,
    }).lean();

    if (!doc) {
      return null;
    }

    return {
      id: doc._id.toString(),
      name: doc.name,
      sales_rep_id: doc.sales_rep_id.toString(),
      day_of_week: doc.day_of_week,
    };
  }
}
