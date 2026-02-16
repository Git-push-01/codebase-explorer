import { Request, Response, NextFunction } from 'express';

/**
 * Request logger — logs method, URL, status code, and duration.
 */
export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const start = Date.now();

  res.on('finish', () => {
    const duration = Date.now() - start;
    const status = res.statusCode;
    const color = status >= 400 ? '\x1b[31m' : status >= 300 ? '\x1b[33m' : '\x1b[32m';
    const reset = '\x1b[0m';

    console.log(
      `${color}${req.method}${reset} ${req.originalUrl} → ${color}${status}${reset} (${duration}ms)`
    );
  });

  next();
}
