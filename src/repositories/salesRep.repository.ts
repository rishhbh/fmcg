import { Types } from 'mongoose';
import { SalesRep } from '../models';

export interface SalesRepRecord {
  id: string;
  name: string;
  phone: string;
  distributor_id: string;
}

export interface ISalesRepRepository {
  findById(id: string): Promise<SalesRepRecord | null>;
}

export class SalesRepRepository implements ISalesRepRepository {
  public async findById(id: string): Promise<SalesRepRecord | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }

    const doc = await SalesRep.findById(id).lean();
    if (!doc) {
      return null;
    }

    return {
      id: doc._id.toString(),
      name: doc.name,
      phone: doc.phone,
      distributor_id: doc.distributor_id.toString(),
    };
  }
}
