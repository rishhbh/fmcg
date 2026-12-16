import { NextFunction, Request, RequestHandler, Response } from 'express';
import { z } from 'zod';
import { BadRequestError } from '../errors/AppError';

export interface RequestValidationSchemas<
  TBody extends z.ZodType = z.ZodType,
  TQuery extends z.ZodType = z.ZodType,
  TParams extends z.ZodType = z.ZodType,
> {
  body?: TBody;
  query?: TQuery;
  params?: TParams;
}

export interface ValidatedRequestData<
  TBody = unknown,
  TQuery = unknown,
  TParams = unknown,
> {
  body: TBody;
  query: TQuery;
  params: TParams;
}

interface ValidationIssueDetail {
  path: string;
  message: string;
}

export class RequestValidationMiddleware {
  public static validate<
    TBody extends z.ZodType = z.ZodType,
    TQuery extends z.ZodType = z.ZodType,
    TParams extends z.ZodType = z.ZodType,
  >(schemas: RequestValidationSchemas<TBody, TQuery, TParams>): RequestHandler {
    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const parsed: ValidatedRequestData = {
          body: req.body,
          query: req.query,
          params: req.params,
        };
        const issues: ValidationIssueDetail[] = [];

        const sections: Array<keyof RequestValidationSchemas> = ['params', 'query', 'body'];
        for (const section of sections) {
          const schema = schemas[section];
          if (!schema) {
            continue;
          }

          const result = await schema.safeParseAsync(req[section]);
          if (!result.success) {
            for (const issue of result.error.issues) {
              const subPath = issue.path.join('.');
              issues.push({
                path: subPath ? `${section}.${subPath}` : section,
                message: issue.message,
              });
            }
          } else {
            parsed[section] = result.data;
          }
        }

        if (issues.length > 0) {
          throw new BadRequestError('Validation failed.', issues);
        }

        if (schemas.body) {
          req.body = parsed.body;
        }

        res.locals.validated = parsed;
        next();
      } catch (err) {
        next(err);
      }
    };
  }
}

export const validateRequest = RequestValidationMiddleware.validate;

export function getValidatedData<
  TBody = unknown,
  TQuery = unknown,
  TParams = unknown,
>(res: Response): ValidatedRequestData<TBody, TQuery, TParams> {
  return res.locals.validated as ValidatedRequestData<TBody, TQuery, TParams>;
}
