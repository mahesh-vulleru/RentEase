import { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';

const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

export function isValidObjectId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    OBJECT_ID_REGEX.test(value) &&
    mongoose.Types.ObjectId.isValid(value)
  );
}

export function validateObjectIdParam(paramName = 'id') {
  return (req: Request, res: Response, next: NextFunction): void => {
    const value = req.params[paramName];
    if (!isValidObjectId(value)) {
      res.status(400).json({ message: `Invalid ${paramName} parameter` });
      return;
    }
    next();
  };
}

export function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function isPositiveNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

export function parsePositiveInt(value: unknown, fallback: number, max = 100): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return fallback;
  }
  return Math.min(Math.floor(parsed), max);
}
