import type { Request, Response, NextFunction } from 'express';
import { type ZodSchema, ZodError } from 'zod';
import { ApiError } from '../errors/index.js';
import { ERROR_CODES } from '../config/index.js';

export const validate = (schema: ZodSchema) => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      schema.parse({
        body: req.body,
        query: req.query,
        params: req.params,
      });
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        const details: Record<string, string[]> = {};

        error.errors.forEach((err) => {
          const path = err.path.slice(1).join('.');
          if (!details[path]) {
            details[path] = [];
          }
          details[path].push(err.message);
        });

        next(
          ApiError.badRequest('Validation failed', ERROR_CODES.VALIDATION_ERROR, details)
        );
        return;
      }
      next(error);
    }
  };
};
