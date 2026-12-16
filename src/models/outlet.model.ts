import { Schema, Types, model } from 'mongoose';

export interface IOutlet {
  name: string;
  beat_id: Types.ObjectId;
  lat: number;
  lng: number;
  credit_limit: number;
  current_due: number;
}

const outletSchema = new Schema<IOutlet>({
  name: { type: String, required: true, trim: true },
  beat_id: {
    type: Schema.Types.ObjectId,
    ref: 'Beat',
    required: true,
    index: true,
  },
  lat: { type: Number, required: true },
  lng: { type: Number, required: true },
  credit_limit: { type: Number, required: true, min: 0 },
  current_due: { type: Number, default: 0, min: 0 },
});

export const Outlet = model<IOutlet>('Outlet', outletSchema);

export default Outlet;
