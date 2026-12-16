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
  findById(id: string): Promise<OutletRecord | null>;
  findByBeatId(beatId: string): Promise<OutletRecord[]>;
}

export class OutletRepository implements IOutletRepository {
  private toRecord(doc: {
    _id: Types.ObjectId;
    name: string;
    beat_id: Types.ObjectId;
    lat: number;
    lng: number;
    credit_limit: number;
    current_due: number;
  }): OutletRecord {
    return {
      id: doc._id.toString(),
      name: doc.name,
      beat_id: doc.beat_id.toString(),
      lat: doc.lat,
      lng: doc.lng,
      credit_limit: doc.credit_limit,
      current_due: doc.current_due,
    };
  }

  public async findById(id: string): Promise<OutletRecord | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }

    const doc = await Outlet.findById(id).lean();
    if (!doc) {
      return null;
    }

    return this.toRecord(doc);
  }

  public async findByBeatId(beatId: string): Promise<OutletRecord[]> {
    if (!Types.ObjectId.isValid(beatId)) {
      return [];
    }

    const docs = await Outlet.find({
      beat_id: new Types.ObjectId(beatId),
    }).lean();

    return docs.map((doc) => this.toRecord(doc));
  }
}
