import type { Response } from 'express';

export interface SuccessResponse<T> {
  success: true;
  data: T;
  message?: string;
}

export interface ErrorResponse {
  success: false;
  error: string;
  code?: string;
  details?: Record<string, string[]>;
}

export const sendSuccess = <T>(
  res: Response,
  dataOrStatusCode: T | number,
  dataOrMessage?: T | string,
  message?: string
): Response => {
  // Handle both signatures:
  // sendSuccess(res, data, message?) - 2-3 params
  // sendSuccess(res, statusCode, data, message?) - 3-4 params

  let statusCode = 200;
  let data: T;
  let msg: string | undefined;

  if (typeof dataOrStatusCode === 'number') {
    // Old signature: sendSuccess(res, statusCode, data, message?)
    statusCode = dataOrStatusCode;
    data = dataOrMessage as T;
    msg = message;
  } else {
    // New signature: sendSuccess(res, data, message?)
    data = dataOrStatusCode as T;
    msg = dataOrMessage as string | undefined;
  }

  const response: SuccessResponse<T> = {
    success: true,
    data,
    ...(msg && { message: msg }),
  };

  return res.status(statusCode).json(response);
};

export const sendError = (
  res: Response,
  statusCode: number,
  error: string,
  code?: string,
  details?: Record<string, string[]>
): Response => {
  const response: ErrorResponse = {
    success: false,
    error,
    ...(code && { code }),
    ...(details && { details }),
  };

  return res.status(statusCode).json(response);
};

export const successResponse = <T>(
  data: T,
  message?: string
): SuccessResponse<T> => {
  return {
    success: true,
    data,
    ...(message && { message }),
  };
};
