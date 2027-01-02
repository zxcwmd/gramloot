import type { NextFunction, Request, Response } from 'express';
import { ApiError } from '../lib/errors.js';

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
const WINDOW_MS = 60_000;

/** Очень простой in-memory лимитер: защищает от случайных штормов запросов. */
export function rateLimit(options: { key: string; limit: number }): (req: Request, _res: Response, next: NextFunction) => void {
  return (req, _res, next) => {
    const identity = req.user?.id ?? req.ip ?? 'anonymous';
    const bucketKey = `${options.key}:${identity}`;
    const now = Date.now();
    const bucket = buckets.get(bucketKey);

    if (!bucket || bucket.resetAt <= now) {
      buckets.set(bucketKey, { count: 1, resetAt: now + WINDOW_MS });
      next();
      return;
    }
    if (bucket.count >= options.limit) {
      next(ApiError.tooMany('Слишком много запросов. Подождите немного.'));
      return;
    }
    bucket.count += 1;
    next();
  };
}

setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}, 5 * 60_000).unref?.();
