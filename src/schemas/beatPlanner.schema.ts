import { z } from 'zod';

function parseQueryCoordinate(min: number, max: number, label: string) {
  return z
    .string()
    .trim()
    .min(1, `${label} query parameter cannot be empty.`)
    .transform((val, ctx) => {
      const parsed = Number(val);
      if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
        ctx.addIssue({
          code: 'custom',
          message: `Invalid ${label} coordinate. Must be a number between ${min} and ${max}.`,
        });
        return z.NEVER;
      }
      return parsed;
    });
}

export const getBeatPlanParamsSchema = z.object({
  repId: z.string().trim().min(1, 'repId is required.'),
});

export const getBeatPlanQuerySchema = z
  .object({
    date: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date query parameter. Expected format YYYY-MM-DD.')
      .optional(),
    lat: parseQueryCoordinate(-90, 90, 'lat').optional(),
    lng: parseQueryCoordinate(-180, 180, 'lng').optional(),
  })
  .superRefine((data, ctx) => {
    const hasLat = data.lat !== undefined;
    const hasLng = data.lng !== undefined;
    if (hasLat !== hasLng) {
      ctx.addIssue({
        code: 'custom',
        path: [hasLat ? 'lng' : 'lat'],
        message: 'Both lat and lng query parameters must be provided together.',
      });
    }
  });

export const getBeatPlanSchema = {
  params: getBeatPlanParamsSchema,
  query: getBeatPlanQuerySchema,
};

export type GetBeatPlanParams = z.infer<typeof getBeatPlanParamsSchema>;
export type GetBeatPlanQuery = z.infer<typeof getBeatPlanQuerySchema>;
