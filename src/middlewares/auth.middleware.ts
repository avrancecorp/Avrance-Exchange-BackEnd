import type { Request, Response, NextFunction } from 'express';
import { verifyAccessToken } from '../utils/index.js';
import { ApiError } from '../errors/index.js';
import { ERROR_CODES, MESSAGES } from '../config/index.js';
import { prisma } from '../lib/index.js';

export const authenticate = (
  req: Request,
  _res: Response,
  next: NextFunction
): void => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw ApiError.unauthorized(MESSAGES.UNAUTHORIZED, ERROR_CODES.UNAUTHORIZED);
    }

    const token = authHeader.substring(7);

    if (!token) {
      throw ApiError.unauthorized(MESSAGES.UNAUTHORIZED, ERROR_CODES.UNAUTHORIZED);
    }

    const decoded = verifyAccessToken(token);
    req.user = {
      userId: decoded.userId,
      email: decoded.email,
    };

    next();
  } catch (error) {
    if (error instanceof ApiError) {
      next(error);
      return;
    }

    next(ApiError.unauthorized(MESSAGES.UNAUTHORIZED, ERROR_CODES.INVALID_TOKEN));
  }
};

export const requireAdmin = async (
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = req.user?.userId;

    if (!userId) {
      throw ApiError.unauthorized(MESSAGES.UNAUTHORIZED, ERROR_CODES.UNAUTHORIZED);
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });

    if (!user || user.role !== 'ADMIN') {
      throw ApiError.forbidden('Admin access required', ERROR_CODES.FORBIDDEN);
    }

    next();
  } catch (error) {
    if (error instanceof ApiError) {
      next(error);
      return;
    }
    next(ApiError.forbidden('Admin access required', ERROR_CODES.FORBIDDEN));
  }
};
