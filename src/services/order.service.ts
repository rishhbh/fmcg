import { BusinessRuleError, NotFoundError } from '../errors/AppError';
import { IOrderItem } from '../models';
import {
  IOrderRepository,
  IOutletRepository,
  IProductRepository,
  ISalesRepRepository,
  IVisitRepository,
  OrderRecord,
  ProductRecord,
} from '../repositories';
import { DateUtils } from '../utils/date';

export interface CreateOrderItemInput {
  sku_code: string;
  qty: number;
}

export interface CreateOrderInput {
  sales_rep_id: string;
  outlet_id: string;
  items: CreateOrderItemInput[];
}

export interface IOrderService {
  createOrder(input: CreateOrderInput): Promise<OrderRecord>;
}

export class OrderService implements IOrderService {
  constructor(
    private readonly salesRepRepository: ISalesRepRepository,
    private readonly outletRepository: IOutletRepository,
    private readonly visitRepository: IVisitRepository,
    private readonly productRepository: IProductRepository,
    private readonly orderRepository: IOrderRepository,
  ) {}

  private mergeDuplicateItems(items: CreateOrderItemInput[]): CreateOrderItemInput[] {
    const quantitiesBySku = new Map<string, number>();

    for (const item of items) {
      quantitiesBySku.set(item.sku_code, (quantitiesBySku.get(item.sku_code) ?? 0) + item.qty);
    }

    return Array.from(quantitiesBySku.entries()).map(([sku_code, qty]) => ({
      sku_code,
      qty,
    }));
  }

  public async createOrder(input: CreateOrderInput): Promise<OrderRecord> {
    const rep = await this.salesRepRepository.findById(input.sales_rep_id);
    if (!rep) {
      throw new NotFoundError('Sales rep not found.');
    }

    const outlet = await this.outletRepository.findById(input.outlet_id);
    if (!outlet) {
      throw new NotFoundError('Outlet not found.');
    }

    const { dayStart, dayEnd } = DateUtils.resolveDateAndDay();
    const visitedOutletIds = await this.visitRepository.findVisitedOutletIdsInRange(
      rep.id,
      [outlet.id],
      dayStart,
      dayEnd,
    );

    if (!visitedOutletIds.has(outlet.id)) {
      throw new BusinessRuleError(
        'CHECK_IN_REQUIRED',
        'Sales rep must check in at this outlet today before placing an order.',
      );
    }

    const normalizedItems = this.mergeDuplicateItems(input.items);
    const skuCodes = normalizedItems.map((item) => item.sku_code);
    const products = await this.productRepository.findBySkuCodes(skuCodes);
    const productsBySku = new Map<string, ProductRecord>(
      products.map((product) => [product.sku_code, product]),
    );

    const missingSkus = skuCodes.filter((sku) => !productsBySku.has(sku));
    if (missingSkus.length > 0) {
      throw new BusinessRuleError(
        'PRODUCT_NOT_FOUND',
        `Product(s) not found for SKU(s): ${missingSkus.join(', ')}.`,
        400,
        { missing_skus: missingSkus },
      );
    }

    const insufficientItems: Array<{
      sku_code: string;
      requested_qty: number;
      available_qty: number;
    }> = [];

    for (const item of normalizedItems) {
      const product = productsBySku.get(item.sku_code)!;
      if (item.qty > product.stock_qty) {
        insufficientItems.push({
          sku_code: item.sku_code,
          requested_qty: item.qty,
          available_qty: product.stock_qty,
        });
      }
    }

    if (insufficientItems.length > 0) {
      const first = insufficientItems[0];
      throw new BusinessRuleError(
        'INSUFFICIENT_STOCK',
        `Insufficient stock for SKU "${first.sku_code}". Requested: ${first.requested_qty}, available: ${first.available_qty}.`,
        400,
        { insufficient_items: insufficientItems },
      );
    }

    const orderItems: IOrderItem[] = normalizedItems.map((item) => {
      const product = productsBySku.get(item.sku_code)!;
      return {
        sku_code: item.sku_code,
        qty: item.qty,
        unit_price: product.unit_price,
      };
    });

    const rawTotal = orderItems.reduce((sum, item) => sum + item.qty * item.unit_price, 0);
    const orderTotal = Math.round(rawTotal * 100) / 100;

    if (orderTotal + outlet.current_due > outlet.credit_limit) {
      throw new BusinessRuleError(
        'CREDIT_LIMIT_EXCEEDED',
        `Order total (${orderTotal}) plus current due (${outlet.current_due}) exceeds outlet credit limit (${outlet.credit_limit}).`,
        400,
        {
          order_total: orderTotal,
          current_due: outlet.current_due,
          credit_limit: outlet.credit_limit,
        },
      );
    }

    return this.orderRepository.executeAtomicOrder({
      sales_rep_id: rep.id,
      outlet_id: outlet.id,
      total_amount: orderTotal,
      items: orderItems,
    });
  }
}
