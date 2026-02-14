export class ApiError extends Error {
  public readonly statusCode: number;
  public readonly code?: string;
  public readonly details?: Record<string, string[]>;
  public readonly isOperational: boolean;

  constructor(
    statusCode: number,
    message: string,
    code?: string,
    details?: Record<string, string[]>
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;

    Object.setPrototypeOf(this, ApiError.prototype);
    Error.captureStackTrace(this, this.constructor);
  }

  static badRequest(message: string, code?: string, details?: Record<string, string[]>): ApiError {
    return new ApiError(400, message, code, details);
  }

  static unauthorized(message: string, code?: string): ApiError {
    return new ApiError(401, message, code);
  }

  static forbidden(message: string, code?: string): ApiError {
    return new ApiError(403, message, code);
  }

  static notFound(message: string, code?: string): ApiError {
    return new ApiError(404, message, code);
  }

  static conflict(message: string, code?: string): ApiError {
    return new ApiError(409, message, code);
  }

  static internal(message: string, code?: string): ApiError {
    return new ApiError(500, message, code);
  }
}
