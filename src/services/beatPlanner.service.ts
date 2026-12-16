import { NotFoundError } from '../errors/AppError';
import { DayOfWeek } from '../models';
import {
  IBeatRepository,
  IOutletRepository,
  ISalesRepRepository,
  IVisitRepository,
} from '../repositories';
import { DateUtils } from '../utils/date';
import { Coordinates, GeoDistanceCalculator } from '../utils/haversine';

export interface GetBeatPlanInput {
  repId: string;
  date?: string;
  repLocation?: Coordinates;
}

export interface BeatOutletDto {
  id: string;
  name: string;
  lat: number;
  lng: number;
  distance_from_rep_meters: number | null;
  credit_limit: number;
  current_due: number;
  visited_today: boolean;
}

export interface BeatPlanBeatDto {
  id: string;
  name: string;
  outlets: BeatOutletDto[];
}

export interface BeatPlanResponseDto {
  date: string;
  day_of_week: DayOfWeek;
  beat: BeatPlanBeatDto | null;
}

export interface IBeatPlannerService {
  getBeatPlan(input: GetBeatPlanInput): Promise<BeatPlanResponseDto>;
}

export class BeatPlannerService implements IBeatPlannerService {
  constructor(
    private readonly salesRepRepository: ISalesRepRepository,
    private readonly beatRepository: IBeatRepository,
    private readonly outletRepository: IOutletRepository,
    private readonly visitRepository: IVisitRepository,
    private readonly geoCalculator: GeoDistanceCalculator,
  ) {}

  public async getBeatPlan(input: GetBeatPlanInput): Promise<BeatPlanResponseDto> {
    const { date, dayOfWeek, dayStart, dayEnd } = DateUtils.resolveDateAndDay(input.date);

    const rep = await this.salesRepRepository.findById(input.repId);
    if (!rep) {
      throw new NotFoundError('Sales rep not found.');
    }

    const beat = await this.beatRepository.findByRepAndDay(rep.id, dayOfWeek);
    if (!beat) {
      return {
        date,
        day_of_week: dayOfWeek,
        beat: null,
      };
    }

    const outlets = await this.outletRepository.findByBeatId(beat.id);
    const outletIds = outlets.map((outlet) => outlet.id);

    const visitedOutletIds = await this.visitRepository.findVisitedOutletIdsInRange(
      rep.id,
      outletIds,
      dayStart,
      dayEnd,
    );

    const outletDtos: BeatOutletDto[] = outlets.map((outlet) => ({
      id: outlet.id,
      name: outlet.name,
      lat: outlet.lat,
      lng: outlet.lng,
      distance_from_rep_meters: input.repLocation
        ? this.geoCalculator.calculateMeters(input.repLocation, {
            lat: outlet.lat,
            lng: outlet.lng,
          })
        : null,
      credit_limit: outlet.credit_limit,
      current_due: outlet.current_due,
      visited_today: visitedOutletIds.has(outlet.id),
    }));

    if (input.repLocation) {
      outletDtos.sort(
        (a, b) => (a.distance_from_rep_meters ?? 0) - (b.distance_from_rep_meters ?? 0),
      );
    }

    return {
      date,
      day_of_week: dayOfWeek,
      beat: {
        id: beat.id,
        name: beat.name,
        outlets: outletDtos,
      },
    };
  }
}
