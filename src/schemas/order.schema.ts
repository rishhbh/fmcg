import { z } from 'zod';

export const orderItemInputSchema = z.object({
  sku_code: z.string().trim().min(1, 'sku_code is required.'),
  qty: z
    .number({ message: 'qty is required and must be a valid integer.' })
    .int('qty must be an integer.')
    .min(1, 'qty must be at least 1.'),
});

export const createOrderBodySchema = z.object({
  sales_rep_id: z.string().trim().min(1, 'sales_rep_id is required.'),
  outlet_id: z.string().trim().min(1, 'outlet_id is required.'),
  items: z
    .array(orderItemInputSchema, { message: 'items must be a non-empty array.' })
    .min(1, 'items must contain at least one item.'),
});

export const createOrderSchema = {
  body: createOrderBodySchema,
};

export const parseOrderNoteBodySchema = z.object({
  note: z
    .string({ message: 'note is required and must be a string.' })
    .trim()
    .min(1, 'note cannot be empty.')
    .max(2000, 'note cannot exceed 2000 characters.'),
});

export const parseOrderNoteSchema = {
  body: parseOrderNoteBodySchema,
};

export type OrderItemInput = z.infer<typeof orderItemInputSchema>;
export type CreateOrderBody = z.infer<typeof createOrderBodySchema>;
export type ParseOrderNoteBody = z.infer<typeof parseOrderNoteBodySchema>;
