import { Schema, Types, model } from 'mongoose';

export interface ISalesRep {
  name: string;
  phone: string;
  distributor_id: Types.ObjectId;
}

const salesRepSchema = new Schema<ISalesRep>({
  name: { type: String, required: true, trim: true },
  phone: { type: String, required: true, trim: true },
  distributor_id: {
    type: Schema.Types.ObjectId,
    ref: 'Distributor',
    required: true,
    index: true,
  },
});

export const SalesRep = model<ISalesRep>('SalesRep', salesRepSchema);

export default SalesRep;
