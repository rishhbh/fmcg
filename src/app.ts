import express, { Application, NextFunction, Request, Response } from 'express';
import { getDBStatus } from './config/db';

export const app: Application = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({
    status: 'ok',
    db: getDBStatus(),
    timestamp: new Date().toISOString(),
  });
});

app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: 'Not Found' });
});

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[app] Unhandled error:', err);
  res.status(500).json({ error: 'Internal Server Error' });
});

export default app;
