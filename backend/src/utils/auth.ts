import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import type { IUser, UserRole } from '../models/User.js';

export interface AuthTokenPayload {
  id: string;
  role: UserRole;
  tokenVersion: number;
  iat?: number;
  exp?: number;
}

export interface SafeUserDTO {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  phone?: string;
  avatar?: string;
  isActive: boolean;
  lastLoginAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(email: string): boolean {
  return typeof email === 'string' && EMAIL_REGEX.test(email.trim());
}

export function validatePasswordStrength(password: string): string | null {
  if (typeof password !== 'string' || password.length < 8) {
    return 'Password must be at least 8 characters long';
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return 'Password must contain at least one letter and one number';
  }
  return null;
}

export function signAuthToken(user: {
  id: string;
  role: UserRole;
  tokenVersion?: number;
}): string {
  const payload: AuthTokenPayload = {
    id: user.id,
    role: user.role,
    tokenVersion: user.tokenVersion ?? 0,
  };
  return jwt.sign(payload, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

export function verifyAuthToken(token: string): AuthTokenPayload {
  const decoded = jwt.verify(token, env.jwtSecret);
  if (!decoded || typeof decoded !== 'object' || !('id' in decoded)) {
    throw new Error('Invalid token payload');
  }
  const payload = decoded as Partial<AuthTokenPayload>;
  if (!payload.id || typeof payload.id !== 'string') {
    throw new Error('Invalid token subject');
  }
  return {
    id: payload.id,
    role: (payload.role as UserRole) || 'tenant',
    tokenVersion: typeof payload.tokenVersion === 'number' ? payload.tokenVersion : 0,
    iat: payload.iat,
    exp: payload.exp,
  };
}

export function extractBearerToken(authHeader?: string): string | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  return token.length > 0 ? token : null;
}

export function hashOpaqueToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function sanitizeUser(
  user: Pick<
    IUser,
    'name' | 'email' | 'role' | 'phone' | 'avatar' | 'isActive' | 'lastLoginAt' | 'createdAt' | 'updatedAt'
  > & { id?: string; _id?: unknown }
): SafeUserDTO {
  const id = user.id ?? (user._id ? String(user._id) : '');
  return {
    id,
    name: user.name,
    email: user.email,
    role: user.role,
    ...(user.phone !== undefined ? { phone: user.phone } : {}),
    ...(user.avatar !== undefined ? { avatar: user.avatar } : {}),
    isActive: user.isActive ?? true,
    ...(user.lastLoginAt !== undefined ? { lastLoginAt: user.lastLoginAt } : {}),
    ...(user.createdAt !== undefined ? { createdAt: user.createdAt } : {}),
    ...(user.updatedAt !== undefined ? { updatedAt: user.updatedAt } : {}),
  };
}
