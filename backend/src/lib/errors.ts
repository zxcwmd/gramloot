import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { ZodError } from 'zod';

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }

  static badRequest(message = 'Некорректный запрос', details?: unknown) {
    return new ApiError(400, 'bad_request', message, details);
  }
  static unauthorized(message = 'Требуется авторизация') {
    return new ApiError(401, 'unauthorized', message);
  }
  static forbidden(message = 'Недостаточно прав') {
    return new ApiError(403, 'forbidden', message);
  }
  static notFound(message = 'Не найдено') {
    return new ApiError(404, 'not_found', message);
  }
  static conflict(message = 'Конфликт состояния', details?: unknown) {
    return new ApiError(409, 'conflict', message, details);
  }
  static tooMany(message = 'Слишком много запросов') {
    return new ApiError(429, 'rate_limited', message);
  }
  static insufficientFunds(message = 'Недостаточно Gram-монет') {
    return new ApiError(402, 'insufficient_funds', message);
  }
}

export function asyncHandler(
  handler: (req: Request, res: Response, next: NextFunction) => Promise<unknown> | unknown,
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({ error: { code: 'not_found', message: 'Маршрут не найден' } });
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (res.headersSent) return;

  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: 'validation_error',
        message: 'Проверьте отправленные данные',
        details: err.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
      },
    });
    return;
  }

  if (err instanceof ApiError) {
    res.status(err.status).json({
      error: { code: err.code, message: err.message, details: err.details },
    });
    return;
  }

  const message = err instanceof Error ? err.message : 'Неизвестная ошибка';
  console.error('[api] unhandled error:', err);
  res.status(500).json({
    error: {
      code: 'internal_error',
      message: config_safe_message(message),
    },
  });
}

function config_safe_message(message: string): string {
  return process.env.NODE_ENV === 'production' ? 'Внутренняя ошибка сервера' : message;
}
