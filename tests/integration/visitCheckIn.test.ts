import request from 'supertest';
import app from '../../src/app';
import { Beat, Distributor, Outlet, SalesRep, Visit } from '../../src/models';
import { InMemoryMongoHelper } from '../helpers/mongoMemory';
import {
    describe,
    it,
    expect,
    beforeAll,
    afterAll,
    beforeEach,
} from '@jest/globals';

describe('POST /api/v1/visits/check-in (Integration)', () => {
  const mongo = new InMemoryMongoHelper();

  let repId: string;
  let outletId: string;

  beforeAll(async () => {
    await mongo.start();
  });

  afterAll(async () => {
    await mongo.stop();
  });

  beforeEach(async () => {
    await mongo.clearCollections();

    const distributor = await Distributor.create({
      name: 'XYZ Central Distributors',
      region_code: 'REG-TEST-01',
    });

    const rep = await SalesRep.create({
      name: 'Rahul Verma',
      phone: '+91-9876543210',
      distributor_id: distributor._id,
    });

    const beat = await Beat.create({
      name: 'Monday Test Beat',
      sales_rep_id: rep._id,
      day_of_week: 'MONDAY',
    });

    const outlet = await Outlet.create({
      name: 'Gupta General Store',
      beat_id: beat._id,
      lat: 28.6139,
      lng: 77.209,
      credit_limit: 10000,
      current_due: 2000,
    });

    repId = rep._id.toString();
    outletId = outlet._id.toString();
  });

  it('succeeds with 201 Created when rep checks in within 500 meters', async () => {
    const res = await request(app)
      .post('/api/v1/visits/check-in')
      .send({
        sales_rep_id: repId,
        outlet_id: outletId,
        lat: 28.6145,
        lng: 77.2095,
      });

    expect(res.status).toBe(201);
    expect(res.body.sales_rep_id).toBe(repId);
    expect(res.body.outlet_id).toBe(outletId);
    expect(res.body.distance_meters).toBeGreaterThan(0);
    expect(res.body.distance_meters).toBeLessThanOrEqual(500);
    expect(res.body.checked_in_at).toBeDefined();

    const visitCount = await Visit.countDocuments();
    expect(visitCount).toBe(1);
  });

  it('rejects check-in with 400 Bad Request when distance exceeds 500 meters', async () => {
    const res = await request(app)
      .post('/api/v1/visits/check-in')
      .send({
        sales_rep_id: repId,
        outlet_id: outletId,
        lat: 28.63,
        lng: 77.22,
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('500m geofence limit');
    expect(res.body.details.distance_meters).toBeGreaterThan(500);

    const visitCount = await Visit.countDocuments();
    expect(visitCount).toBe(0);
  });
});
