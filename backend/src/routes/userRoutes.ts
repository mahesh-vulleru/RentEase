import { Router, Response } from 'express';
import { AuthRequest, authorizeSelfOrAdmin, protect } from '../middleware/auth.js';
import { User } from '../models/User.js';

const router = Router();
const PHONE_REGEX = /^[+\d\s()-]{7,20}$/;

function isValidAvatar(value: string): boolean {
  if (value === '') return true;
  if (value.startsWith('/uploads/')) return value.length <= 500;
  if (/^https?:\/\/.+/i.test(value)) return value.length <= 500;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(value)) {
    return value.length <= 700_000;
  }
  return false;
}

function toProfileDTO(user: {
  id?: string;
  _id?: unknown;
  name: string;
  email: string;
  role: string;
  phone?: string;
  avatar?: string;
  bio?: string;
  address?: string;
  isActive?: boolean;
  lastLoginAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}) {
  return {
    id: user.id ?? String(user._id ?? ''),
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone ?? '',
    avatar: user.avatar ?? '',
    bio: user.bio ?? '',
    address: user.address ?? '',
    isActive: user.isActive ?? true,
    ...(user.lastLoginAt ? { lastLoginAt: user.lastLoginAt } : {}),
    ...(user.createdAt ? { createdAt: user.createdAt } : {}),
    ...(user.updatedAt ? { updatedAt: user.updatedAt } : {}),
  };
}

router.get('/profile', protect, async (req: AuthRequest, res: Response) => {
  try {
    const user = await User.findById(req.user?.id).select('-password');
    if (!user) {
      res.status(404).json({ message: 'User profile not found' });
      return;
    }
    res.json({ user: toProfileDTO(user) });
  } catch {
    res.status(500).json({ message: 'Unable to load profile' });
  }
});

router.put('/profile', protect, async (req: AuthRequest, res: Response) => {
  try {
    const body = (req.body ?? {}) as {
      name?: unknown;
      phone?: unknown;
      avatar?: unknown;
      bio?: unknown;
      address?: unknown;
    };

    const updates: Record<string, string> = {};
    const errors: Record<string, string> = {};

    if (body.name !== undefined) {
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      if (name.length < 2 || name.length > 100) {
        errors.name = 'Full name must be between 2 and 100 characters';
      } else {
        updates.name = name;
      }
    }

    if (body.phone !== undefined) {
      const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
      if (phone && !PHONE_REGEX.test(phone)) {
        errors.phone = 'Please enter a valid phone number';
      } else {
        updates.phone = phone;
      }
    }

    if (body.avatar !== undefined) {
      const avatar = typeof body.avatar === 'string' ? body.avatar.trim() : '';
      if (!isValidAvatar(avatar)) {
        errors.avatar = 'Avatar must be a valid image URL or uploaded image under 500 KB';
      } else {
        updates.avatar = avatar;
      }
    }

    if (body.bio !== undefined) {
      const bio = typeof body.bio === 'string' ? body.bio.trim() : '';
      if (bio.length > 500) {
        errors.bio = 'Bio must be 500 characters or fewer';
      } else {
        updates.bio = bio;
      }
    }

    if (body.address !== undefined) {
      const address = typeof body.address === 'string' ? body.address.trim() : '';
      if (address.length > 200) {
        errors.address = 'Address must be 200 characters or fewer';
      } else {
        updates.address = address;
      }
    }

    if (Object.keys(errors).length > 0) {
      res.status(400).json({ message: Object.values(errors)[0], errors });
      return;
    }

    const updated = await User.findByIdAndUpdate(
      req.user?.id,
      { $set: updates },
      { new: true, runValidators: true }
    ).select('-password');

    if (!updated) {
      res.status(404).json({ message: 'User profile not found' });
      return;
    }

    res.json({
      message: 'Profile updated successfully',
      user: toProfileDTO(updated),
    });
  } catch {
    res.status(400).json({ message: 'Unable to update profile' });
  }
});

router.get(
  '/:id',
  protect,
  authorizeSelfOrAdmin((req) => String(req.params.id ?? '')),
  async (req: AuthRequest, res: Response) => {
    try {
      const user = await User.findById(req.params.id).select('-password');
      if (!user) {
        res.status(404).json({ message: 'User not found' });
        return;
      }
      res.json({ user: toProfileDTO(user) });
    } catch {
      res.status(400).json({ message: 'Invalid user identifier' });
    }
  }
);

export default router;
