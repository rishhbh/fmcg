import { z } from 'zod';

export const checkInBodySchema = z.object({
  sales_rep_id: z.string().trim().min(1, 'sales_rep_id is required.'),
  outlet_id: z.string().trim().min(1, 'outlet_id is required.'),
  lat: z
    .number({ message: 'lat is required and must be a valid number.' })
    .min(-90, 'lat must be between -90 and 90.')
    .max(90, 'lat must be between -90 and 90.'),
  lng: z
    .number({ message: 'lng is required and must be a valid number.' })
    .min(-180, 'lng must be between -180 and 180.')
    .max(180, 'lng must be between -180 and 180.'),
});

export const checkInSchema = {
  body: checkInBodySchema,
};

export type CheckInBody = z.infer<typeof checkInBodySchema>;
