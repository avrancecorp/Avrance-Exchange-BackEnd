import pino, { type Logger } from 'pino';
import { env } from '../config/index.js';

const isDevelopment = env.NODE_ENV === 'development';

export const logger: Logger = pino.default({
  level: isDevelopment ? 'debug' : 'info',
  transport: isDevelopment
    ? {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'SYS:standard',
          ignore: 'pid,hostname',
        },
      }
    : undefined,
  formatters: {
    level: (label: string) => ({ level: label }),
  },
  base: {
    env: env.NODE_ENV,
  },
});

export const createChildLogger = (context: Record<string, unknown>) => {
  return logger.child(context);
};
