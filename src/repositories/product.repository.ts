import { Product } from '../models';

export interface ProductRecord {
  id: string;
  sku_code: string;
  name: string;
  unit_price: number;
  stock_qty: number;
}

export interface IProductRepository {
  findBySkuCodes(skuCodes: string[]): Promise<ProductRecord[]>;
}

export class ProductRepository implements IProductRepository {
  public async findBySkuCodes(skuCodes: string[]): Promise<ProductRecord[]> {
    if (skuCodes.length === 0) {
      return [];
    }

    const docs = await Product.find({
      sku_code: { $in: skuCodes },
    }).lean();

    return docs.map((doc) => ({
      id: doc._id.toString(),
      sku_code: doc.sku_code,
      name: doc.name,
      unit_price: doc.unit_price,
      stock_qty: doc.stock_qty,
    }));
  }
}
