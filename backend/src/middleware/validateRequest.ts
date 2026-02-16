import { Request, Response, NextFunction } from 'express';

/**
 * Simple request body validator factory.
 * Pass an array of required field names — returns 400 if any are missing.
 */
export function requireFields(...fields: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const missing = fields.filter((f) => req.body[f] === undefined || req.body[f] === null || req.body[f] === '');
    if (missing.length > 0) {
      res.status(400).json({
        success: false,
        error: `Missing required fields: ${missing.join(', ')}`,
      });
      return;
    }
    next();
  };
}
