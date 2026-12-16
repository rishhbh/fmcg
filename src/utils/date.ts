import { BadRequestError } from '../errors/AppError';
import { DayOfWeek } from '../models';

const DAY_NAMES: readonly DayOfWeek[] = [
  'SUNDAY',
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
];

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export interface ResolvedDateInfo {
  date: string;
  dayOfWeek: DayOfWeek;
  dayStart: Date;
  dayEnd: Date;
}

export class DateUtils {
  public static resolveDateAndDay(rawDate?: string): ResolvedDateInfo {
    const dateStr = rawDate === undefined ? new Date().toISOString().slice(0, 10) : rawDate.trim();

    if (!ISO_DATE_PATTERN.test(dateStr)) {
      throw new BadRequestError('Invalid date query parameter. Expected format YYYY-MM-DD.');
    }

    const [yearStr, monthStr, dayStr] = dateStr.split('-');
    const year = Number(yearStr);
    const month = Number(monthStr);
    const day = Number(dayStr);

    const utcDate = new Date(Date.UTC(year, month - 1, day));
    if (
      utcDate.getUTCFullYear() !== year ||
      utcDate.getUTCMonth() !== month - 1 ||
      utcDate.getUTCDate() !== day
    ) {
      throw new BadRequestError(`Invalid calendar date: "${dateStr}".`);
    }

    const dayOfWeek = DAY_NAMES[utcDate.getUTCDay()];
    const dayStart = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
    const dayEnd = new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 999));

    return {
      date: dateStr,
      dayOfWeek,
      dayStart,
      dayEnd,
    };
  }
}
