import mongoose, { ClientSession, Types } from 'mongoose';
import { BusinessRuleError, NotFoundError } from '../errors/AppError';
import { IOrderItem, Order, OrderStatus, Outlet, Product } from '../models';

export interface OrderRecord {
  id: string;
  outlet_id: string;
  sales_rep_id: string;
  status: OrderStatus;
  total_amount: number;
  items: IOrderItem[];
  created_at: Date;
}

export interface ExecuteAtomicOrderInput {
  sales_rep_id: string;
  outlet_id: string;
  total_amount: number;
  items: IOrderItem[];
}

export interface IOrderRepository {
  executeAtomicOrder(input: ExecuteAtomicOrderInput): Promise<OrderRecord>;
}

export class OrderRepository implements IOrderRepository {
  private isUnsupportedTransactionError(err: unknown): boolean {
    if (!err || typeof err !== 'object') {
      return false;
    }
    const maybeErr = err as {
      code?: number;
      message?: string;
      originalError?: unknown;
    };
    if (
      maybeErr.code === 20 ||
      (typeof maybeErr.message === 'string' &&
        (maybeErr.message.includes('Transaction numbers are only allowed on a replica set') ||
          maybeErr.message.includes('does not support retryable writes')))
    ) {
      return true;
    }
    return this.isUnsupportedTransactionError(maybeErr.originalError);
  }

  private toOrderRecord(doc: {
    _id: Types.ObjectId;
    outlet_id: Types.ObjectId;
    sales_rep_id: Types.ObjectId;
    status: OrderStatus;
    total_amount: number;
    items: IOrderItem[];
    created_at: Date;
  }): OrderRecord {
    return {
      id: doc._id.toString(),
      outlet_id: doc.outlet_id.toString(),
      sales_rep_id: doc.sales_rep_id.toString(),
      status: doc.status,
      total_amount: doc.total_amount,
      items: doc.items.map((item) => ({
        sku_code: item.sku_code,
        qty: item.qty,
        unit_price: item.unit_price,
      })),
      created_at: doc.created_at,
    };
  }

  private async runOrderOperations(
    input: ExecuteAtomicOrderInput,
    session?: ClientSession,
  ): Promise<OrderRecord> {
    const deductedItems: IOrderItem[] = [];
    let outletCharged = false;

    try {
      for (const item of input.items) {
        const updatedProduct = await Product.findOneAndUpdate(
          {
            sku_code: item.sku_code,
            stock_qty: { $gte: item.qty },
          },
          { $inc: { stock_qty: -item.qty } },
          { returnDocument: 'after', ...(session ? { session } : {}) },
        );

        if (!updatedProduct) {
          const existing = await Product.findOne(
            { sku_code: item.sku_code },
            null,
            session ? { session } : undefined,
          ).lean();

          if (!existing) {
            throw new BusinessRuleError(
              'PRODUCT_NOT_FOUND',
              `Product with SKU "${item.sku_code}" was not found.`,
            );
          }

          throw new BusinessRuleError(
            'INSUFFICIENT_STOCK',
            `Insufficient stock for SKU "${item.sku_code}". Requested: ${item.qty}, available: ${existing.stock_qty}.`,
            400,
            {
              sku_code: item.sku_code,
              requested_qty: item.qty,
              available_qty: existing.stock_qty,
            },
          );
        }

        deductedItems.push(item);
      }

      const updatedOutlet = await Outlet.findOneAndUpdate(
        {
          _id: new Types.ObjectId(input.outlet_id),
          $expr: {
            $lte: [{ $add: ['$current_due', input.total_amount] }, '$credit_limit'],
          },
        },
        { $inc: { current_due: input.total_amount } },
        { returnDocument: 'after', ...(session ? { session } : {}) },
      );

      if (!updatedOutlet) {
        const existingOutlet = await Outlet.findById(
          input.outlet_id,
          null,
          session ? { session } : undefined,
        ).lean();

        if (!existingOutlet) {
          throw new NotFoundError('Outlet not found.');
        }

        throw new BusinessRuleError(
          'CREDIT_LIMIT_EXCEEDED',
          `Order total (${input.total_amount}) plus current due (${existingOutlet.current_due}) exceeds outlet credit limit (${existingOutlet.credit_limit}).`,
          400,
          {
            order_total: input.total_amount,
            current_due: existingOutlet.current_due,
            credit_limit: existingOutlet.credit_limit,
          },
        );
      }

      outletCharged = true;

      const orderPayload = {
        outlet_id: new Types.ObjectId(input.outlet_id),
        sales_rep_id: new Types.ObjectId(input.sales_rep_id),
        status: 'CONFIRMED' as const,
        total_amount: input.total_amount,
        items: input.items,
      };

      const createdOrder = session
        ? (await Order.create([orderPayload], { session }))[0]
        : await Order.create(orderPayload);

      return this.toOrderRecord(createdOrder);
    } catch (err) {
      if (!session) {
        if (outletCharged) {
          await Outlet.updateOne(
            { _id: new Types.ObjectId(input.outlet_id) },
            { $inc: { current_due: -input.total_amount } },
          ).catch(() => undefined);
        }

        for (const item of deductedItems) {
          await Product.updateOne(
            { sku_code: item.sku_code },
            { $inc: { stock_qty: item.qty } },
          ).catch(() => undefined);
        }
      }

      throw err;
    }
  }

  public async executeAtomicOrder(input: ExecuteAtomicOrderInput): Promise<OrderRecord> {
    const session = await mongoose.startSession();
    try {
      let createdOrder!: OrderRecord;
      await session.withTransaction(async () => {
        createdOrder = await this.runOrderOperations(input, session);
      });
      return createdOrder;
    } catch (err) {
      if (this.isUnsupportedTransactionError(err)) {
        return this.runOrderOperations(input);
      }
      throw err;
    } finally {
      await session.endSession();
    }
  }
}
