import { NextFunction, Request, Response } from 'express';
import { getValidatedData } from '../middleware/validate.middleware';
import { CreateOrderBody, ParseOrderNoteBody } from '../schemas';
import { IOrderService } from '../services/order.service';
import { IOrderNoteParserService } from '../services/orderNoteParser.service';

export class OrderController {
  constructor(
    private readonly orderService: IOrderService,
    private readonly orderNoteParserService: IOrderNoteParserService,
  ) {}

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

  public parseNote = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { body } = getValidatedData<ParseOrderNoteBody>(res);

      const parsed = await this.orderNoteParserService.parseNote(body.note);

      res.status(200).json(parsed);
    } catch (err) {
      next(err);
    }
  };
}
