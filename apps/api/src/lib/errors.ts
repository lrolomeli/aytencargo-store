export class AppError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly statusCode = 400,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const badRequest = (code: string, message: string, details?: unknown) =>
  new AppError(code, message, 400, details);

export const unauthorized = (message = 'Sesión inválida o expirada') =>
  new AppError('UNAUTHENTICATED', message, 401);

export const forbidden = (code: string, message: string) =>
  new AppError(code, message, 403);

export const notFound = (code: string, message: string) =>
  new AppError(code, message, 404);

export const conflict = (code: string, message: string, details?: unknown) =>
  new AppError(code, message, 409, details);

export const locked = (message: string) => new AppError('ACCOUNT_LOCKED', message, 423);

export const serviceUnavailable = (code: string, message: string, details?: unknown) =>
  new AppError(code, message, 503, details);
