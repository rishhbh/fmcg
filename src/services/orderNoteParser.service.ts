import { z } from 'zod';
import { GroqClient, IGroqClient } from '../clients';
import logger from '../config/logger';
import { AppError } from '../errors/AppError';
import { IProductRepository, ProductRecord } from '../repositories';

export interface ParsedOrderItem {
  sku_code: string;
  qty: number;
}

export interface ParseOrderNoteResult {
  items: ParsedOrderItem[];
}

export interface IOrderNoteParserService {
  parseNote(note: string): Promise<ParseOrderNoteResult>;
}

const parsedItemsArraySchema = z.array(
  z.object({
    sku_code: z.string().trim().min(1),
    qty: z.coerce.number().int().min(1),
  }),
);

const parsedItemsWrapperSchema = z.object({
  items: parsedItemsArraySchema,
});

export class OrderNoteParserService implements IOrderNoteParserService {
  private static readonly SYSTEM_PROMPT = [
    'You are a strict order-extraction parser for an FMCG distributor catalog.',
    'Your ONLY task is to extract ordered products and integer quantities from a field sales rep note and map them strictly to the provided product catalog.',
    'Rules:',
    '1. Output ONLY a raw JSON array in this exact format: [{"sku_code":"<exact sku_code from catalog>","qty":<positive integer>}].',
    '2. Do NOT wrap the output in markdown or code fences (no ```json or ```), and do NOT include any prose, comments, or extra keys.',
    '3. ONLY use sku_code values that appear verbatim in the provided catalog. Never invent, guess, or alter a sku_code.',
    '4. Map informal, abbreviated, or multilingual (e.g. Hinglish) product names to a catalog SKU ONLY when the match is unambiguous.',
    '5. Combine repeated mentions of the same product into a single item with the summed integer quantity.',
    '6. Ignore items not found in the catalog or items without a clear positive quantity. If nothing matches, output [].',
  ].join('\n');

  constructor(
    private readonly productRepository: IProductRepository,
    private readonly groqClient: IGroqClient,
  ) {}

  private buildUserPrompt(note: string, products: ProductRecord[]): string {
    const catalog = products.map((product) => ({
      sku_code: product.sku_code,
      name: product.name,
      unit_price: product.unit_price,
    }));

    return `Catalog:\n${JSON.stringify(catalog)}\n\nNote:\n${JSON.stringify(note)}`;
  }

  private parseAndGroundItems(rawContent: string, validSkuSet: Set<string>): ParsedOrderItem[] {
    const cleaned = GroqClient.stripMarkdownCodeFences(rawContent);

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(cleaned);
    } catch (err) {
      logger.error({ err, rawContent: cleaned }, 'LLM returned non-JSON output for parse-note.');
      throw new AppError('Failed to parse structured JSON from LLM output.', 502, 'LLM_INVALID_JSON');
    }

    let rawItems: Array<{ sku_code: string; qty: number }>;
    if (Array.isArray(parsedJson)) {
      const arrayResult = parsedItemsArraySchema.safeParse(parsedJson);
      if (!arrayResult.success) {
        throw new AppError(
          'LLM output array did not match expected schema.',
          502,
          'LLM_INVALID_SCHEMA',
        );
      }
      rawItems = arrayResult.data;
    } else {
      const wrapperResult = parsedItemsWrapperSchema.safeParse(parsedJson);
      if (!wrapperResult.success) {
        throw new AppError(
          'LLM output did not match expected JSON array schema.',
          502,
          'LLM_INVALID_SCHEMA',
        );
      }
      rawItems = wrapperResult.data.items;
    }

    const mergedBySku = new Map<string, number>();
    for (const item of rawItems) {
      if (!validSkuSet.has(item.sku_code)) {
        logger.warn({ sku_code: item.sku_code }, 'Dropped hallucinated SKU not found in catalog.');
        continue;
      }
      mergedBySku.set(item.sku_code, (mergedBySku.get(item.sku_code) ?? 0) + item.qty);
    }

    return Array.from(mergedBySku.entries()).map(([sku_code, qty]) => ({
      sku_code,
      qty,
    }));
  }

  public async parseNote(note: string): Promise<ParseOrderNoteResult> {
    const products = await this.productRepository.findAll();
    if (products.length === 0) {
      return { items: [] };
    }

    const completion = await this.groqClient.complete(
      [
        { role: 'system', content: OrderNoteParserService.SYSTEM_PROMPT },
        { role: 'user', content: this.buildUserPrompt(note, products) },
      ],
      { temperature: 0 },
    );

    const validSkuSet = new Set(products.map((product) => product.sku_code));
    const items = this.parseAndGroundItems(completion.content, validSkuSet);

    return { items };
  }
}
