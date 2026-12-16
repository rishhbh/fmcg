import { Schema, Types, model } from 'mongoose';

export interface IVisit {
  sales_rep_id: Types.ObjectId;
  outlet_id: Types.ObjectId;
  lat: number;
  lng: number;
  distance_meters: number;
  checked_in_at: Date;
}

const visitSchema = new Schema<IVisit>({
  sales_rep_id: {
    type: Schema.Types.ObjectId,
    ref: 'SalesRep',
    required: true,
    index: true,
  },
  outlet_id: {
    type: Schema.Types.ObjectId,
    ref: 'Outlet',
    required: true,
    index: true,
  },
  lat: { type: Number, required: true },
  lng: { type: Number, required: true },
  distance_meters: { type: Number, required: true, min: 0 },
  checked_in_at: { type: Date, default: Date.now, index: true },
});

export const Visit = model<IVisit>('Visit', visitSchema);

export default Visit;
