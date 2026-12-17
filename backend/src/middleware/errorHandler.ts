import { NextFunction, Request, Response } from 'express';

interface AppError extends Error {
  statusCode?: number;
  code?: number | string;
  kind?: string;
  path?: string;
  errors?: Record<string, { message?: string }>;
  keyValue?: Record<string, unknown>;
}

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({ message: `Route not found: ${req.originalUrl}` });
}

export function errorHandler(
  err: AppError,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  const isDev = process.env.NODE_ENV === 'development';
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal Server Error';

  if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid ${err.path || 'resource'} identifier`;
  } else if (err.name === 'ValidationError' && err.errors) {
    statusCode = 400;
    const messages = Object.values(err.errors)
      .map((e) => e.message)
      .filter(Boolean);
    message = messages.length > 0 ? messages.join(', ') : 'Validation failed';
  } else if (err.code === 11000) {
    statusCode = 409;
    const fields = err.keyValue ? Object.keys(err.keyValue).join(', ') : 'field';
    message = `Duplicate value for ${fields}`;
  } else if (err.name === 'MulterError') {
    statusCode = 400;
    message = err.message || 'File upload error';
  } else if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Not authorized, invalid or expired token';
  }

  if (statusCode >= 500) {
    console.error(`[Error] ${req.method} ${req.originalUrl} -> ${statusCode}:`, err.message);
    if (!isDev) {
      message = 'Internal Server Error';
    }
  }

  res.status(statusCode).json({
    message,
    ...(isDev && { stack: err.stack }),
  });
}
