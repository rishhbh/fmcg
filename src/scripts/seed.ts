import { connectDB, disconnectDB } from '../config/db';
import logger from '../config/logger';
import {
  Beat,
  Distributor,
  Order,
  Outlet,
  Product,
  SalesRep,
  Visit,
} from '../models';

async function seed(): Promise<void> {
  const ifEmpty = process.argv.includes('--if-empty');

  try {
    await connectDB();

    if (ifEmpty) {
      const existingDistributors = await Distributor.countDocuments();
      if (existingDistributors > 0) {
        logger.info('Database already seeded. Skipping.');
        return;
      }
    }

    await Promise.all([
      Order.deleteMany({}),
      Visit.deleteMany({}),
      Outlet.deleteMany({}),
      Beat.deleteMany({}),
      SalesRep.deleteMany({}),
      Distributor.deleteMany({}),
      Product.deleteMany({}),
    ]);

    const distributor = await Distributor.create({
      name: 'XYZ Central Distributors',
      region_code: 'REG-CENTRAL-01',
    });

    const salesReps = await SalesRep.insertMany([
      {
        name: 'Rahul Verma',
        phone: '+91-9876543210',
        distributor_id: distributor._id,
      },
      {
        name: 'Priya Nair',
        phone: '+91-9876543211',
        distributor_id: distributor._id,
      },
    ]);

    const beats = await Beat.insertMany([
      {
        name: 'North Market Beat',
        sales_rep_id: salesReps[0]._id,
        day_of_week: 'MONDAY',
      },
      {
        name: 'South Market Beat',
        sales_rep_id: salesReps[1]._id,
        day_of_week: 'TUESDAY',
      },
    ]);

    const outlets = await Outlet.insertMany([
      {
        name: 'Gupta General Store',
        beat_id: beats[0]._id,
        lat: 28.6139,
        lng: 77.209,
        credit_limit: 10000,
        current_due: 2000,
      },
      {
        name: 'Mahalaxmi Supermart',
        beat_id: beats[0]._id,
        lat: 28.6215,
        lng: 77.2167,
        credit_limit: 15000,
        current_due: 3500,
      },
      {
        name: 'City Corner Kirana',
        beat_id: beats[0]._id,
        lat: 28.6082,
        lng: 77.1995,
        credit_limit: 10000,
        current_due: 0,
      },
      {
        name: 'Annapurna Provision Store',
        beat_id: beats[1]._id,
        lat: 28.5355,
        lng: 77.241,
        credit_limit: 20000,
        current_due: 5000,
      },
      {
        name: 'Lakshmi Daily Needs',
        beat_id: beats[1]._id,
        lat: 28.5494,
        lng: 77.2512,
        credit_limit: 12000,
        current_due: 2000,
      },
    ]);

    const products = await Product.insertMany([
      {
        sku_code: 'SKU-FMCG-001',
        name: 'Classic Bath Soap 100g',
        unit_price: 35,
        stock_qty: 500,
      },
      {
        sku_code: 'SKU-FMCG-002',
        name: 'Herbal Shampoo 200ml',
        unit_price: 145,
        stock_qty: 250,
      },
      {
        sku_code: 'SKU-FMCG-003',
        name: 'Refined Sunflower Oil 1L',
        unit_price: 160,
        stock_qty: 300,
      },
      {
        sku_code: 'SKU-FMCG-004',
        name: 'Masala Instant Noodles 70g',
        unit_price: 15,
        stock_qty: 1000,
      },
      {
        sku_code: 'SKU-FMCG-005',
        name: 'Detergent Powder 1kg',
        unit_price: 110,
        stock_qty: 400,
      },
    ]);

    logger.info(
      {
        distributors: 1,
        salesReps: salesReps.length,
        beats: beats.length,
        outlets: outlets.length,
        products: products.length,
      },
      'Database seeded successfully.',
    );
  } catch (err) {
    logger.error({ err }, 'Database seeding failed.');
    process.exitCode = 1;
  } finally {
    await disconnectDB().catch((closeErr) => {
      logger.error({ err: closeErr }, 'Failed to close Mongoose connection after seed.');
      process.exitCode = 1;
    });
  }
}

void seed();
