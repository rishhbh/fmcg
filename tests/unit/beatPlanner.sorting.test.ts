import { BeatPlannerService } from '../../src/services/beatPlanner.service';
import {
  IBeatRepository,
  IOutletRepository,
  ISalesRepRepository,
  IVisitRepository,
  OutletRecord,
} from '../../src/repositories';
import { GeoDistanceCalculator } from '../../src/utils/haversine';
import {
    describe,
    it,
    expect,
    jest
} from '@jest/globals';

describe('BeatPlannerService - Outlet Distance Sorting (Unit)', () => {
  const repId = 'rep-1';
  const beatId = 'beat-1';
  const repLocation = { lat: 28.608, lng: 77.199 };

  const unsortedOutlets: OutletRecord[] = [
    {
      id: 'out-far',
      name: 'Farther Supermart',
      beat_id: beatId,
      lat: 28.625,
      lng: 77.22,
      credit_limit: 15000,
      current_due: 3000,
    },
    {
      id: 'out-near',
      name: 'Nearest Kirana',
      beat_id: beatId,
      lat: 28.6082,
      lng: 77.1995,
      credit_limit: 10000,
      current_due: 1000,
    },
    {
      id: 'out-mid',
      name: 'Midway General Store',
      beat_id: beatId,
      lat: 28.6139,
      lng: 77.209,
      credit_limit: 12000,
      current_due: 2000,
    },
  ];

  function createService(visitedIds: string[] = []): BeatPlannerService {
    const salesRepRepo: ISalesRepRepository = {
      findById: jest.fn<ISalesRepRepository['findById']>().mockResolvedValue({
        id: repId,
        name: 'Rahul Verma',
        phone: '+91-9876543210',
        distributor_id: 'dist-1',
      }),
    };

    const beatRepo: IBeatRepository = {
      findByRepAndDay: jest.fn<IBeatRepository['findByRepAndDay']>().mockResolvedValue({
        id: beatId,
        name: 'North Market Beat',
        sales_rep_id: repId,
        day_of_week: 'MONDAY',
      }),
    };

    const outletRepo: IOutletRepository = {
      findById: jest.fn<IOutletRepository['findById']>(),
      findByBeatId: jest.fn<IOutletRepository['findByBeatId']>().mockResolvedValue(unsortedOutlets),
    };

    const visitRepo: IVisitRepository = {
      create: jest.fn<IVisitRepository['create']>(),
      findVisitedOutletIdsInRange: jest
        .fn<IVisitRepository['findVisitedOutletIdsInRange']>()
        .mockResolvedValue(new Set(visitedIds)),
    };

    return new BeatPlannerService(
      salesRepRepo,
      beatRepo,
      outletRepo,
      visitRepo,
      new GeoDistanceCalculator(),
    );
  }

  it('sorts outlets strictly from nearest to farthest when rep coordinates are provided', async () => {
    const service = createService(['out-mid']);

    const result = await service.getBeatPlan({
      repId,
      date: '2026-12-14',
      repLocation,
    });

    expect(result.date).toBe('2026-12-14');
    expect(result.day_of_week).toBe('MONDAY');
    expect(result.beat).not.toBeNull();

    const outlets = result.beat!.outlets;
    expect(outlets.map((o) => o.id)).toEqual(['out-near', 'out-mid', 'out-far']);

    expect(outlets[0].distance_from_rep_meters).not.toBeNull();
    expect(outlets[1].distance_from_rep_meters).not.toBeNull();
    expect(outlets[2].distance_from_rep_meters).not.toBeNull();
    expect(outlets[0].distance_from_rep_meters!).toBeLessThan(
      outlets[1].distance_from_rep_meters!,
    );
    expect(outlets[1].distance_from_rep_meters!).toBeLessThan(
      outlets[2].distance_from_rep_meters!,
    );

    expect(outlets[0].visited_today).toBe(false);
    expect(outlets[1].visited_today).toBe(true);
    expect(outlets[2].visited_today).toBe(false);
  });

  it('returns null distances and preserves original order when rep coordinates are omitted', async () => {
    const service = createService();

    const result = await service.getBeatPlan({
      repId,
      date: '2026-12-14',
    });

    const outlets = result.beat!.outlets;
    expect(outlets.map((o) => o.id)).toEqual(['out-far', 'out-near', 'out-mid']);
    expect(outlets.every((o) => o.distance_from_rep_meters === null)).toBe(true);
  });
});
