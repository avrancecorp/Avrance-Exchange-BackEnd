import type { TokenPayload } from '../utils/jwt.util.js';
import type { GeoInfo } from '../middlewares/geo.middleware.js';

declare global {
  namespace Express {
    interface Request {
      user?: TokenPayload;
      geo?: GeoInfo;
    }
  }
}

export {};
