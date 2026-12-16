import { Schema, model } from 'mongoose';

export interface IProduct {
  sku_code: string;
  name: string;
  unit_price: number;
  stock_qty: number;
}

const productSchema = new Schema<IProduct>({
  sku_code: { type: String, required: true, unique: true, trim: true },
  name: { type: String, required: true, trim: true },
  unit_price: { type: Number, required: true, min: 0 },
  stock_qty: { type: Number, required: true, min: 0 },
});

export const Product = model<IProduct>('Product', productSchema);

export default Product;
