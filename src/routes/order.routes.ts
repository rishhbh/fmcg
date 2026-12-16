import { Router } from 'express';
import { OrderController } from '../controllers/order.controller';
import { validateRequest } from '../middleware/validate.middleware';
import {
  OrderRepository,
  OutletRepository,
  ProductRepository,
  SalesRepRepository,
  VisitRepository,
} from '../repositories';
import { createOrderSchema } from '../schemas';
import { OrderService } from '../services/order.service';

export function createOrderRouter(): Router {
  const router = Router();

  const orderService = new OrderService(
    new SalesRepRepository(),
    new OutletRepository(),
    new VisitRepository(),
    new ProductRepository(),
    new OrderRepository(),
  );
  const orderController = new OrderController(orderService);

  router.post('/', validateRequest(createOrderSchema), orderController.createOrder);

  return router;
}
