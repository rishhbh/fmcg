import { Schema, Types, model } from 'mongoose';

export const ORDER_STATUSES = ['CONFIRMED', 'REJECTED'] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export interface IOrderItem {
  sku_code: string;
  qty: number;
  unit_price: number;
}

export interface IOrder {
  outlet_id: Types.ObjectId;
  sales_rep_id: Types.ObjectId;
  status: OrderStatus;
  total_amount: number;
  items: IOrderItem[];
  created_at: Date;
}

const orderItemSchema = new Schema<IOrderItem>(
  {
    sku_code: { type: String, required: true, trim: true },
    qty: { type: Number, required: true, min: 1 },
    unit_price: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const orderSchema = new Schema<IOrder>({
  outlet_id: {
    type: Schema.Types.ObjectId,
    ref: 'Outlet',
    required: true,
    index: true,
  },
  sales_rep_id: {
    type: Schema.Types.ObjectId,
    ref: 'SalesRep',
    required: true,
    index: true,
  },
  status: {
    type: String,
    enum: ORDER_STATUSES,
    required: true,
  },
  total_amount: { type: Number, required: true, min: 0 },
  items: { type: [orderItemSchema], required: true },
  created_at: { type: Date, default: Date.now },
});

export const Order = model<IOrder>('Order', orderSchema);

export default Order;
