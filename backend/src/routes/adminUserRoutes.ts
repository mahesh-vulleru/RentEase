import { Router } from 'express';
import { isObjectIdOrHexString } from 'mongoose';
import { authorize, protect } from '../middleware/auth.js';
import { User, USER_ROLES, type IUser } from '../models/User.js';

const router = Router();
router.use(protect, authorize('admin'));

const fields = 'name email role isActive createdAt';

function summary({ id, name, email, role, isActive, createdAt }: IUser) {
  return { id, name, email, role, isActive, createdAt };
}

function positiveInteger(value: unknown, max: number) {
  return typeof value === 'string' && /^[1-9]\d*$/.test(value) && Number(value) <= max
    ? Number(value) : null;
}

router.get('/', async (req, res) => {
  const { search = '', role, status } = req.query;
  const page = positiveInteger(req.query.page ?? '1', 1_000_000);
  const limit = positiveInteger(req.query.limit ?? '20', 100);
  if (!page || !limit || typeof search !== 'string' || search.length > 100 ||
      (role !== undefined && !USER_ROLES.some(value => value === role)) ||
      (status !== undefined && status !== 'active' && status !== 'inactive')) {
    res.status(400).json({ message: 'Invalid search, role, status or pagination.' });
    return;
  }

  const term = new RegExp(search.trim().replace(/[.*+?^$(){}|[\]\\]/g, '\\$&'), 'i');
  const filter = {
    ...(typeof role === 'string' && { role }),
    ...(status && { isActive: status === 'active' }),
    ...(search.trim() && { $or: [{ name: term }, { email: term }] }),
  };
  try {
    const [users, total] = await Promise.all([
      User.find(filter).select(fields).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit),
      User.countDocuments(filter),
    ]);
    res.json({ users: users.map(summary), page, limit, total, totalPages: Math.ceil(total / limit) });
  } catch {
    res.status(500).json({ message: 'Unable to load users.' });
  }
});

router.get('/:id', async (req, res) => {
  if (!isObjectIdOrHexString(req.params.id)) {
    res.status(400).json({ message: 'Invalid user identifier.' });
    return;
  }
  try {
    const user = await User.findById(req.params.id).select(fields + ' phone lastLoginAt');
    if (!user) {
      res.status(404).json({ message: 'User not found.' });
      return;
    }
    res.json({ user: { ...summary(user), phone: user.phone, lastLoginAt: user.lastLoginAt } });
  } catch {
    res.status(500).json({ message: 'Unable to load user details.' });
  }
});

export default router;
