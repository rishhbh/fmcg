import { NextFunction, Request, Response } from 'express';
import { getValidatedData } from '../middleware/validate.middleware';
import { CreateOrderBody } from '../schemas';
import { IOrderService } from '../services/order.service';

export class OrderController {
  constructor(private readonly orderService: IOrderService) {}

  public createOrder = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { body } = getValidatedData<CreateOrderBody>(res);

      const order = await this.orderService.createOrder({
        sales_rep_id: body.sales_rep_id,
        outlet_id: body.outlet_id,
        items: body.items,
      });

      res.status(201).json(order);
    } catch (err) {
      next(err);
    }
  };
}
