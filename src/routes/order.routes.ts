import { Router } from 'express';
import { groqClient } from '../clients';
import { OrderController } from '../controllers/order.controller';
import { rateLimiters } from '../config/rateLimits';
import { rateLimit } from '../middleware/rateLimit.middleware';
import { validateRequest } from '../middleware/validate.middleware';
import {
  OrderRepository,
  OutletRepository,
  ProductRepository,
  SalesRepRepository,
  VisitRepository,
} from '../repositories';
import { createOrderSchema, parseOrderNoteSchema } from '../schemas';
import { OrderService } from '../services/order.service';
import { OrderNoteParserService } from '../services/orderNoteParser.service';

export function createOrderRouter(): Router {
  const router = Router();

  const productRepository = new ProductRepository();

  const orderService = new OrderService(
    new SalesRepRepository(),
    new OutletRepository(),
    new VisitRepository(),
    productRepository,
    new OrderRepository(),
  );
  const orderNoteParserService = new OrderNoteParserService(productRepository, groqClient);
  const orderController = new OrderController(orderService, orderNoteParserService);

  router.post(
    '/',
    rateLimit(rateLimiters.createOrder),
    validateRequest(createOrderSchema),
    orderController.createOrder,
  );
  router.post(
    '/parse-note',
    rateLimit(rateLimiters.parseOrderNote),
    validateRequest(parseOrderNoteSchema),
    orderController.parseNote,
  );

  return router;
}
