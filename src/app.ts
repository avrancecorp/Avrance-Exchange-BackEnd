import express, { type Application } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import pinoHttp from 'pino-http';
import { env } from './config/index.js';
import { logger } from './lib/index.js';
import { globalRateLimiter, errorHandler, geoTracker } from './middlewares/index.js';
import routes from './routes/index.js';

export const createApp = (): Application => {
  const app = express();

  app.use(helmet());

  app.use(
    cors({
      origin: [
        env.FRONTEND_URL,
        'http://localhost:3000',
        'http://localhost:3001',
        'http://localhost:3003',
        'http://134.122.38.49:3000',
        'http://134.122.38.49',
        'https://traderea.com',
      ],
      credentials: true,
    })
  );

  app.use(globalRateLimiter);

  app.use(express.json({ limit: '10kb' }));
  app.use(express.urlencoded({ extended: true, limit: '10kb' }));
  app.use(cookieParser());
  app.use(geoTracker);

  app.use(
    pinoHttp.default({
      logger,
      autoLogging: env.NODE_ENV !== 'test',
    })
  );

  app.get('/health', (_req, res) => {
    res.status(200).json({
      success: true,
      data: {
        status: 'healthy',
        timestamp: new Date().toISOString(),
      },
    });
  });

  app.use(env.API_PREFIX, routes);

  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      error: 'Route not found',
      code: 'NOT_FOUND',
    });
  });

  app.use(errorHandler);

  return app;
};
