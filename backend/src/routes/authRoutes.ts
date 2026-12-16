import { Router, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AuthRequest, protect } from '../middleware/auth.js';
import { User, UserRole } from '../models/User.js';

const router = Router();

function signToken(id: string): string {
  return jwt.sign({ id }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

router.post('/register', async (req, res: Response) => {
  try {
    const { name, email, password, role, phone } = req.body as {
      name: string;
      email: string;
      password: string;
      role?: UserRole;
      phone?: string;
    };

    const existing = await User.findOne({ email });
    if (existing) {
      res.status(400).json({ message: 'Email is already registered' });
      return;
    }

    const allowedRoles: UserRole[] = ['tenant', 'owner', 'agent'];
    const assignedRole: UserRole = role && allowedRoles.includes(role) ? role : 'tenant';

    const user = await User.create({
      name,
      email,
      password,
      role: assignedRole,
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
    res.status(400).json({ message: (error as Error).message });
  }
});

router.post('/login', async (req, res: Response) => {
  try {
    const { email, password } = req.body as { email: string; password: string };
    const user = await User.findOne({ email }).select('+password');
    if (!user || !(await user.comparePassword(password))) {
      res.status(401).json({ message: 'Invalid email or password' });
      return;
    }

    const token = signToken(user.id);
    res.json({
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
    res.status(500).json({ message: (error as Error).message });
  }
});

router.get('/me', protect, (req: AuthRequest, res: Response) => {
  res.json({ user: req.user });
});

export default router;
