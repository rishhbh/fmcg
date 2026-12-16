import request from 'supertest';
import app from '../../src/app';
import { Beat, Distributor, Order, Outlet, Product, SalesRep, Visit } from '../../src/models';
import { OrderRepository } from '../../src/repositories';
import { InMemoryMongoHelper } from '../helpers/mongoMemory';
import {
    describe,
    it,
    expect,
    beforeAll,
    afterAll,
    beforeEach,
} from '@jest/globals';

describe('POST /api/v1/orders (Integration)', () => {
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

    await Product.insertMany([
      {
        sku_code: 'SKU-FMCG-001',
        name: 'Classic Bath Soap 100g',
        unit_price: 35,
        stock_qty: 100,
      },
      {
        sku_code: 'SKU-FMCG-002',
        name: 'Herbal Shampoo 200ml',
        unit_price: 150,
        stock_qty: 10,
      },
      {
        sku_code: 'SKU-FMCG-003',
        name: 'Refined Sunflower Oil 1L',
        unit_price: 200,
        stock_qty: 100,
      },
    ]);

    await Visit.create({
      sales_rep_id: rep._id,
      outlet_id: outlet._id,
      lat: 28.6139,
      lng: 77.209,
      distance_meters: 0,
      checked_in_at: new Date(),
    });

    repId = rep._id.toString();
    outletId = outlet._id.toString();
  });

  it('creates confirmed order, deducts product stock, and increases outlet current_due', async () => {
    const res = await request(app)
      .post('/api/v1/orders')
      .send({
        sales_rep_id: repId,
        outlet_id: outletId,
        items: [
          { sku_code: 'SKU-FMCG-001', qty: 10 },
          { sku_code: 'SKU-FMCG-002', qty: 4 },
        ],
      });

    expect(res.status).toBe(201);
    expect(res.body.status).toBe('CONFIRMED');
    expect(res.body.total_amount).toBe(10 * 35 + 4 * 150);
    expect(res.body.items).toEqual([
      { sku_code: 'SKU-FMCG-001', qty: 10, unit_price: 35 },
      { sku_code: 'SKU-FMCG-002', qty: 4, unit_price: 150 },
    ]);

    const p1 = await Product.findOne({ sku_code: 'SKU-FMCG-001' }).lean();
    const p2 = await Product.findOne({ sku_code: 'SKU-FMCG-002' }).lean();
    const updatedOutlet = await Outlet.findById(outletId).lean();
    const orderCount = await Order.countDocuments();

    expect(p1!.stock_qty).toBe(90);
    expect(p2!.stock_qty).toBe(6);
    expect(updatedOutlet!.current_due).toBe(2000 + 950);
    expect(orderCount).toBe(1);
  });

  it('rejects order with insufficient stock without making partial DB changes', async () => {
    const res = await request(app)
      .post('/api/v1/orders')
      .send({
        sales_rep_id: repId,
        outlet_id: outletId,
        items: [
          { sku_code: 'SKU-FMCG-001', qty: 10 },
          { sku_code: 'SKU-FMCG-002', qty: 25 },
        ],
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('INSUFFICIENT_STOCK');

    const p1 = await Product.findOne({ sku_code: 'SKU-FMCG-001' }).lean();
    const p2 = await Product.findOne({ sku_code: 'SKU-FMCG-002' }).lean();
    const unchangedOutlet = await Outlet.findById(outletId).lean();
    const orderCount = await Order.countDocuments();

    expect(p1!.stock_qty).toBe(100);
    expect(p2!.stock_qty).toBe(10);
    expect(unchangedOutlet!.current_due).toBe(2000);
    expect(orderCount).toBe(0);
  });

  it('rejects order exceeding outlet credit limit without making partial DB changes', async () => {
    const res = await request(app)
      .post('/api/v1/orders')
      .send({
        sales_rep_id: repId,
        outlet_id: outletId,
        items: [
          { sku_code: 'SKU-FMCG-001', qty: 10 },
          { sku_code: 'SKU-FMCG-003', qty: 40 },
        ],
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('CREDIT_LIMIT_EXCEEDED');
    expect(res.body.message).toContain('Order total (8350) plus current due (2000) exceeds outlet credit limit (10000).');

    const p1 = await Product.findOne({ sku_code: 'SKU-FMCG-001' }).lean();
    const p3 = await Product.findOne({ sku_code: 'SKU-FMCG-003' }).lean();
    const unchangedOutlet = await Outlet.findById(outletId).lean();
    const orderCount = await Order.countDocuments();

    expect(p1!.stock_qty).toBe(100);
    expect(p3!.stock_qty).toBe(100);
    expect(unchangedOutlet!.current_due).toBe(2000);
    expect(orderCount).toBe(0);
  });

  it('rolls back deducted stock atomically if credit check fails during execution', async () => {
    const orderRepository = new OrderRepository();

    await expect(
      orderRepository.executeAtomicOrder({
        sales_rep_id: repId,
        outlet_id: outletId,
        total_amount: 9000,
        items: [
          { sku_code: 'SKU-FMCG-001', qty: 5, unit_price: 35 },
          { sku_code: 'SKU-FMCG-002', qty: 2, unit_price: 150 },
        ],
      }),
    ).rejects.toMatchObject({ code: 'CREDIT_LIMIT_EXCEEDED' });

    const p1 = await Product.findOne({ sku_code: 'SKU-FMCG-001' }).lean();
    const p2 = await Product.findOne({ sku_code: 'SKU-FMCG-002' }).lean();
    const unchangedOutlet = await Outlet.findById(outletId).lean();
    const orderCount = await Order.countDocuments();

    expect(p1!.stock_qty).toBe(100);
    expect(p2!.stock_qty).toBe(10);
    expect(unchangedOutlet!.current_due).toBe(2000);
    expect(orderCount).toBe(0);
  });
});
