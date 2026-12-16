import { Schema, model } from 'mongoose';

export interface IDistributor {
  name: string;
  region_code: string;
}

const distributorSchema = new Schema<IDistributor>({
  name: { type: String, required: true, trim: true },
  region_code: { type: String, required: true, unique: true, trim: true },
});

export const Distributor = model<IDistributor>('Distributor', distributorSchema);

export default Distributor;
