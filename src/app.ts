import express, { Application, NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { getDBStatus } from './config/db';
import logger from './config/logger';
import { rateLimiters } from './config/rateLimits';
import { AppError, BusinessRuleError } from './errors/AppError';
import { rateLimit } from './middleware/rateLimit.middleware';
import { createV1Router } from './routes';

export const app: Application = express();

app.use(helmet());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use((req: Request, res: Response, next: NextFunction) => {
  const start = Date.now();
  res.on('finish', () => {
    logger.info(
      {
        method: req.method,
        url: req.originalUrl,
        statusCode: res.statusCode,
        durationMs: Date.now() - start,
      },
      'HTTP request',
    );
  });
  next();
});

app.get('/health', rateLimit(rateLimiters.health), (_req: Request, res: Response) => {
  res.status(200).json({
    status: 'ok',
    db: getDBStatus(),
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/v1', createV1Router());

app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: 'Not Found' });
});

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      logger.error({ err }, err.message);
    } else {
      logger.warn({ statusCode: err.statusCode, code: err.code }, err.message);
    }
    if (err instanceof BusinessRuleError) {
      res.status(err.statusCode).json({
        error: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      });
      return;
    }

    res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
      ...(err.details !== undefined ? { details: err.details } : {}),
    });
    return;
  }

  logger.error({ err }, 'Unhandled application error.');
  res.status(500).json({ error: 'Internal Server Error' });
});

export default app;
