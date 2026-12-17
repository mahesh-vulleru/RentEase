import crypto from 'node:crypto';
import { Router, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AuthRequest, protect } from '../middleware/auth.js';
import { User, UserRole } from '../models/User.js';
import { hashOpaqueToken, isValidEmail, validatePasswordStrength } from '../utils/auth.js';
import { ROLE_PERMISSIONS } from '../utils/permissions.js';

const router = Router();
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[+\d\s()-]{7,20}$/;
const SELF_REGISTER_ROLES: readonly UserRole[] = ['tenant', 'owner', 'agent'];

function signToken(id: string): string {
  return jwt.sign({ id }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

export interface RegisterInput {
  name?: string;
  email?: string;
  password?: string;
  role?: string;
  phone?: string;
}

export function validateRegistrationInput(body: RegisterInput): {
  valid: boolean;
  status?: number;
  message?: string;
  errors?: Record<string, string>;
  normalized?: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    phone?: string;
  };
} {
  const errors: Record<string, string> = {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const rawRole = typeof body.role === 'string' ? body.role.trim().toLowerCase() : 'tenant';

  if (rawRole === 'admin') {
    return {
      valid: false,
      status: 403,
      message: 'Admin accounts cannot be self-registered',
    };
  }

  if (!SELF_REGISTER_ROLES.includes(rawRole as UserRole)) {
    errors.role = 'Role must be tenant, owner, or agent';
  }

  if (name.length < 2 || name.length > 100) {
    errors.name = 'Full name must be between 2 and 100 characters';
  }

  if (!EMAIL_REGEX.test(email)) {
    errors.email = 'Please enter a valid email address';
  }

  if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    errors.password = 'Password must be at least 8 characters and include a letter and a number';
  }

  if (phone && !PHONE_REGEX.test(phone)) {
    errors.phone = 'Please enter a valid phone number';
  }

  if (Object.keys(errors).length > 0) {
    const firstError = Object.values(errors)[0];
    return { valid: false, status: 400, message: firstError, errors };
  }

  return {
    valid: true,
    normalized: {
      name,
      email,
      password,
      role: rawRole as UserRole,
      ...(phone ? { phone } : {}),
    },
  };
}

router.post('/register', async (req, res: Response) => {
  try {
    const validation = validateRegistrationInput((req.body ?? {}) as RegisterInput);
    if (!validation.valid || !validation.normalized) {
      res.status(validation.status ?? 400).json({
        message: validation.message ?? 'Invalid registration data',
        ...(validation.errors ? { errors: validation.errors } : {}),
      });
      return;
    }

    const { name, email, password, role, phone } = validation.normalized;

    const existing = await User.findOne({ email });
    if (existing) {
      res.status(409).json({ message: 'An account with this email already exists' });
      return;
    }

    const user = await User.create({
      name,
      email,
      password,
      role,
      phone,
    });

    const token = signToken(user.id);
    res.status(201).json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
      },
    });
  } catch (error) {
    const err = error as { code?: number; message?: string };
    if (err.code === 11000) {
      res.status(409).json({ message: 'An account with this email already exists' });
      return;
    }
    res.status(400).json({ message: 'Unable to complete registration' });
  }
});

router.post('/login', async (req, res: Response) => {
  try {
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      res.status(400).json({ message: 'Please enter a valid email address' });
      return;
    }

    if (!password) {
      res.status(400).json({ message: 'Password is required' });
      return;
    }

    const user = await User.findOne({ email: rawEmail }).select('+password');
    if (!user || !user.isActive || !(await user.comparePassword(password))) {
      res.status(401).json({ message: 'Invalid email or password' });
      return;
    }

    await User.updateOne({ _id: user.id }, { $set: { lastLoginAt: new Date() } }).catch(() => undefined);

    const token = signToken(user.id);
    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
        avatar: user.avatar,
      },
    });
  } catch {
    res.status(500).json({ message: 'Unable to sign in right now' });
  }
});

router.post('/logout', protect, async (req: AuthRequest, res: Response) => {
  try {
    if (req.body?.allDevices && req.user?.id) {
      await User.updateOne({ _id: req.user.id }, { $inc: { tokenVersion: 1 } }).catch(() => undefined);
    }
    res.json({ message: 'Logged out successfully' });
  } catch {
    res.status(500).json({ message: 'Unable to log out right now' });
  }
});

router.get('/me', protect, (req: AuthRequest, res: Response) => {
  const role = req.user?.role ?? 'tenant';
  res.json({
    user: req.user,
    permissions: ROLE_PERMISSIONS[role],
  });
});

router.get('/permissions', protect, (req: AuthRequest, res: Response) => {
  const role = req.user?.role ?? 'tenant';
  res.json({
    role,
    permissions: ROLE_PERMISSIONS[role],
  });
});

router.post('/forgot-password', async (req, res: Response) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!isValidEmail(email)) {
      res.status(400).json({ message: 'Please enter a valid email address' });
      return;
    }

    const user = await User.findOne({ email });
    if (user && user.isActive) {
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = hashOpaqueToken(rawToken);
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

      await User.updateOne(
        { _id: user.id },
        {
          $set: {
            resetPasswordTokenHash: tokenHash,
            resetPasswordExpiresAt: expiresAt,
          },
        }
      );
    }

    res.json({
      message: 'If an account exists for that email, a password reset link has been sent.',
    });
  } catch {
    res.status(500).json({ message: 'Unable to process password reset request' });
  }
});

router.post('/reset-password', async (req, res: Response) => {
  try {
    const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!token) {
      res.status(400).json({ message: 'Reset token is required' });
      return;
    }

    const passwordError = validatePasswordStrength(password);
    if (passwordError) {
      res.status(400).json({ message: passwordError });
      return;
    }

    const tokenHash = hashOpaqueToken(token);
    const user = await User.findOne({
      resetPasswordTokenHash: tokenHash,
      resetPasswordExpiresAt: { $gt: new Date() },
      isActive: true,
    }).select('+resetPasswordTokenHash +resetPasswordExpiresAt');

    if (!user) {
      res.status(400).json({ message: 'Reset token is invalid or has expired' });
      return;
    }

    user.password = password;
    user.resetPasswordTokenHash = undefined;
    user.resetPasswordExpiresAt = undefined;
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    await user.save();

    res.json({ message: 'Password has been reset successfully. You can now sign in.' });
  } catch {
    res.status(500).json({ message: 'Unable to reset password right now' });
  }
});

export default router;
