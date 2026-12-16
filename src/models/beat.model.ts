import { Schema, Types, model } from 'mongoose';

export const DAYS_OF_WEEK = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
] as const;

export type DayOfWeek = (typeof DAYS_OF_WEEK)[number];

export interface IBeat {
  name: string;
  sales_rep_id: Types.ObjectId;
  day_of_week: DayOfWeek;
}

const beatSchema = new Schema<IBeat>({
  name: { type: String, required: true, trim: true },
  sales_rep_id: {
    type: Schema.Types.ObjectId,
    ref: 'SalesRep',
    required: true,
    index: true,
  },
  day_of_week: {
    type: String,
    enum: DAYS_OF_WEEK,
    required: true,
  },
});

export const Beat = model<IBeat>('Beat', beatSchema);

export default Beat;
