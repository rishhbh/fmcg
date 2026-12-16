import { ValidatedRequestData } from '../middleware/validate.middleware';

declare global {
  namespace Express {
    interface Locals {
      validated?: ValidatedRequestData;
    }
  }
}

export {};
