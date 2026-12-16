import 'dotenv/config';

const NODE_ENVS = ['development', 'production', 'test'] as const;
const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;

type NodeEnv = (typeof NODE_ENVS)[number];
type LogLevel = (typeof LOG_LEVELS)[number];

function parseEnum<T extends string>(
  value: string | undefined,
  allowed: readonly T[],
  fallback: T,
  name: string,
): T {
  if (!value) {
    return fallback;
  }
  if ((allowed as readonly string[]).includes(value)) {
    return value as T;
  }
  throw new Error(`Invalid ${name}: "${value}". Expected one of: ${allowed.join(', ')}`);
}

function parsePort(value: string | undefined, fallback: number): number {
  if (!value) {
    return fallback;
  }
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT: "${value}". Expected an integer between 1 and 65535.`);
  }
  return port;
}

const NODE_ENV = parseEnum<NodeEnv>(process.env.NODE_ENV, NODE_ENVS, 'development', 'NODE_ENV');
const LOG_LEVEL = parseEnum<LogLevel>(
  process.env.LOG_LEVEL,
  LOG_LEVELS,
  NODE_ENV === 'production' ? 'info' : 'debug',
  'LOG_LEVEL',
);
const PORT = parsePort(process.env.PORT, 3000);
const MONGODB_URI = process.env.MONGODB_URI?.trim() || 'mongodb://127.0.0.1:27017/fmcg';
const GROQ_API_KEY = process.env.GROQ_API_KEY?.trim() || undefined;
const GROQ_MODEL = process.env.GROQ_MODEL?.trim() || 'openai/gpt-oss-20b';
const UPSTASH_REDIS_REST_URL = process.env.UPSTASH_REDIS_REST_URL?.trim() || undefined;
const UPSTASH_REDIS_REST_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN?.trim() || undefined;

export const env = Object.freeze({
  NODE_ENV,
  PORT,
  LOG_LEVEL,
  MONGODB_URI,
  GROQ_API_KEY,
  GROQ_MODEL,
  UPSTASH_REDIS_REST_URL,
  UPSTASH_REDIS_REST_TOKEN,
});

export default env;
