import pino from 'pino';
import pretty from 'pino-pretty';
import env from './env';

const isProduction = env.NODE_ENV === 'production';

const stream = isProduction
  ? undefined
  : pretty({
      colorize: true,
      translateTime: 'SYS:standard',
      ignore: 'pid,hostname',
    });

export const logger = stream
  ? pino({ level: env.LOG_LEVEL }, stream)
  : pino({ level: env.LOG_LEVEL });

export default logger;
