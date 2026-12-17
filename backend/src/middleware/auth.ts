import { NextFunction, Request, Response } from 'express';
import { User, UserRole } from '../models/User.js';
import { extractBearerToken, verifyAuthToken } from '../utils/auth.js';

export interface AuthRequest extends Request {
  user?: {
    id: string;
    role: UserRole;
    email: string;
    name: string;
  };
}

export async function protect(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    res.status(401).json({ message: 'Not authorized, missing token' });
    return;
  }

  try {
    const decoded = verifyAuthToken(token);
    const user = await User.findById(decoded.id).select('-password');
    if (!user || !user.isActive) {
      res.status(401).json({ message: 'Not authorized, user not found or inactive' });
      return;
    }

    if (typeof user.tokenVersion === 'number' && decoded.tokenVersion !== user.tokenVersion) {
      res.status(401).json({ message: 'Not authorized, session invalidated' });
      return;
    }

    if (typeof user.changedPasswordAfter === 'function' && user.changedPasswordAfter(decoded.iat)) {
      res.status(401).json({ message: 'Not authorized, password recently changed' });
      return;
    }

    req.user = {
      id: user.id,
      role: user.role,
      email: user.email,
      name: user.name,
    };
    next();
  } catch {
    res.status(401).json({ message: 'Not authorized, invalid token' });
  }
}

export function authorize(...roles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({ message: 'Forbidden: insufficient permissions' });
      return;
    }
    next();
  };
}
