import { Types } from 'mongoose';
import { Outlet } from '../models';

export interface OutletRecord {
  id: string;
  name: string;
  beat_id: string;
  lat: number;
  lng: number;
  credit_limit: number;
  current_due: number;
}

export interface IOutletRepository {
  findByBeatId(beatId: string): Promise<OutletRecord[]>;
}

export class OutletRepository implements IOutletRepository {
  public async findByBeatId(beatId: string): Promise<OutletRecord[]> {
    if (!Types.ObjectId.isValid(beatId)) {
      return [];
    }

    const docs = await Outlet.find({
      beat_id: new Types.ObjectId(beatId),
    }).lean();

    return docs.map((doc) => ({
      id: doc._id.toString(),
      name: doc.name,
      beat_id: doc.beat_id.toString(),
      lat: doc.lat,
      lng: doc.lng,
      credit_limit: doc.credit_limit,
      current_due: doc.current_due,
    }));
  }
}
