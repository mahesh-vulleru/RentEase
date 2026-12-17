import { Router, Response } from 'express';
import { AuthRequest, authorizeSelfOrAdmin, protect } from '../middleware/auth.js';
import { type NotificationPreferences, User } from '../models/User.js';
import { signAuthToken, validatePasswordStrength } from '../utils/auth.js';

const router = Router();
const PHONE_REGEX = /^[+\d\s()-]{7,20}$/;
const DEFAULT_PREFERENCES: NotificationPreferences = {
  emailUpdates: true,
  applicationAlerts: true,
  paymentReminders: true,
  maintenanceUpdates: true,
  securityAlerts: true,
};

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

router.get('/settings', protect, async (req: AuthRequest, res: Response) => {
  try {
    const user = await User.findById(req.user?.id).select('-password');
    if (!user) {
      res.status(404).json({ message: 'User not found' });
      return;
    }

    res.json({
      notificationPreferences: {
        ...DEFAULT_PREFERENCES,
        ...(user.notificationPreferences ?? {}),
      },
      security: {
        lastLoginAt: user.lastLoginAt ?? null,
        passwordChangedAt: user.passwordChangedAt ?? null,
        sessionVersion: user.tokenVersion ?? 0,
      },
    });
  } catch {
    res.status(500).json({ message: 'Unable to load account settings' });
  }
});

router.put('/settings', protect, async (req: AuthRequest, res: Response) => {
  try {
    const body = (req.body ?? {}) as { notificationPreferences?: Record<string, unknown> };
    const incoming = body.notificationPreferences;
    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
      res.status(400).json({ message: 'notificationPreferences object is required' });
      return;
    }

    const allowedKeys: (keyof NotificationPreferences)[] = [
      'emailUpdates',
      'applicationAlerts',
      'paymentReminders',
      'maintenanceUpdates',
      'securityAlerts',
    ];

    const setUpdates: Record<string, boolean> = {};
    for (const key of allowedKeys) {
      if (incoming[key] !== undefined) {
        if (typeof incoming[key] !== 'boolean') {
          res.status(400).json({ message: `Preference "${key}" must be a boolean` });
          return;
        }
        setUpdates[`notificationPreferences.${key}`] = incoming[key] as boolean;
      }
    }

    if (Object.keys(setUpdates).length === 0) {
      res.status(400).json({ message: 'No valid preference fields provided' });
      return;
    }

    const updated = await User.findByIdAndUpdate(
      req.user?.id,
      { $set: setUpdates },
      { new: true }
    ).select('-password');

    if (!updated) {
      res.status(404).json({ message: 'User not found' });
      return;
    }

    res.json({
      message: 'Notification preferences saved',
      notificationPreferences: {
        ...DEFAULT_PREFERENCES,
        ...(updated.notificationPreferences ?? {}),
      },
    });
  } catch {
    res.status(500).json({ message: 'Unable to update notification preferences' });
  }
});

router.post('/change-password', protect, async (req: AuthRequest, res: Response) => {
  try {
    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!currentPassword) {
      res.status(400).json({ message: 'Current password is required' });
      return;
    }

    const strengthError = validatePasswordStrength(newPassword);
    if (strengthError) {
      res.status(400).json({ message: strengthError });
      return;
    }

    if (currentPassword === newPassword) {
      res.status(400).json({ message: 'New password must be different from current password' });
      return;
    }

    const user = await User.findById(req.user?.id).select('+password');
    if (!user) {
      res.status(404).json({ message: 'User not found' });
      return;
    }

    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      res.status(401).json({ message: 'Current password is incorrect' });
      return;
    }

    user.password = newPassword;
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    await user.save();

    const token = signAuthToken({
      id: user.id,
      role: user.role,
      tokenVersion: user.tokenVersion,
    });

    res.json({
      message: 'Password updated successfully',
      token,
    });
  } catch {
    res.status(500).json({ message: 'Unable to change password right now' });
  }
});

router.post('/revoke-sessions', protect, async (req: AuthRequest, res: Response) => {
  try {
    const updated = await User.findByIdAndUpdate(
      req.user?.id,
      { $inc: { tokenVersion: 1 } },
      { new: true }
    ).select('-password');

    if (!updated) {
      res.status(404).json({ message: 'User not found' });
      return;
    }

    const token = signAuthToken({
      id: updated.id,
      role: updated.role,
      tokenVersion: updated.tokenVersion ?? 1,
    });

    res.json({
      message: 'All other sessions have been signed out',
      token,
      sessionVersion: updated.tokenVersion ?? 1,
    });
  } catch {
    res.status(500).json({ message: 'Unable to revoke sessions' });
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
