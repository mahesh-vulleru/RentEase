import { randomBytes } from 'node:crypto';
import { Router, type Response } from 'express';
import { isObjectIdOrHexString, type ClientSession } from 'mongoose';
import { authorize, protect, requirePermission, type AuthRequest } from '../middleware/auth.js';
import { ROLE_PERMISSIONS } from '../utils/permissions.js';
import { isValidEmail } from '../utils/auth.js';
import { User, USER_ROLES, type IUser } from '../models/User.js';

const router = Router();
router.use(protect, authorize('admin'), requirePermission('users:manage'));

const fields = 'name email role isActive createdAt +suspendedAt';

function summary({ id, name, email, role, isActive, createdAt, suspendedAt }: IUser) {
  return { id, name, email, role, isActive, createdAt, ...(suspendedAt && { suspendedAt }) };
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
      (status !== undefined && status !== 'active' && status !== 'inactive' && status !== 'suspended')) {
    res.status(400).json({ message: 'Invalid search, role, status or pagination.' });
    return;
  }

  const term = new RegExp(search.trim().replace(/[.*+?^$(){}|[\]\\]/g, '\\$&'), 'i');
  const filter = {
    ...(typeof role === 'string' && { role }),
    ...(status && { isActive: status === 'active' }),
    ...(status === 'inactive' && { suspendedAt: null }),
    ...(status === 'suspended' && { suspendedAt: { $ne: null } }),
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

router.get('/roles', (_req, res) => {
  res.json({ roles: USER_ROLES, permissions: ROLE_PERMISSIONS });
});

// Write-lock the other active admin (the actor) so simultaneous removals
// cannot both succeed using stale authorization checks.
async function withAdminGuard<T>(
  removingAdmin: boolean, actor: string, write: (session?: ClientSession) => Promise<T>
) {
  if (!removingAdmin) return write();
  return User.db.transaction(async session => {
    const guard = await User.updateOne(
      { _id: actor, role: 'admin', isActive: true },
      { $inc: { __v: 1 } },
      { session, timestamps: false }
    );
    if (!guard.matchedCount) return null;
    return write(session);
  });
}

router.patch('/:id/role', async (req: AuthRequest, res) => {
  const id = String(req.params.id).toLowerCase();
  const actor = req.user!.id;
  const { role, previousRole } = req.body ?? {};
  if (!isObjectIdOrHexString(id) || !USER_ROLES.includes(role) || !USER_ROLES.includes(previousRole) ||
      Object.keys(req.body).some(key => key !== 'role' && key !== 'previousRole')) {
    res.status(400).json({ message: 'Provide a valid user ID, current role and new role.' });
    return;
  }
  if (actor.toLowerCase() === id) {
    res.status(403).json({ message: 'You cannot change your own role.' });
    return;
  }
  if (role === previousRole) {
    res.status(400).json({ message: 'Choose a different role.' });
    return;
  }
  try {
    const user = await withAdminGuard(previousRole === 'admin', actor, async session =>
      User.findOneAndUpdate(
        { _id: id, role: previousRole },
        {
          $set: { role },
          $inc: { tokenVersion: 1 },
          $unset: { resetPasswordTokenHash: 1, resetPasswordExpiresAt: 1 },
          $push: { adminHistory: {
            action: 'roleChanged', actor, previousRole, newRole: role, fields: ['role'], at: new Date(),
          } },
        },
        { new: true, runValidators: true, session }
      ).select(fields)
    );
    if (!user) {
      if (!await User.exists({ _id: id })) {
        res.status(404).json({ message: 'User not found.' });
        return;
      }
      res.status(409).json({ message: 'Role changed or no other active administrator remains. Refresh and try again.' });
      return;
    }
    res.json({ user: summary(user) });
  } catch {
    res.status(500).json({ message: 'Unable to update the role safely.' });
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

function contactFields(body: Record<string, unknown>, creating: boolean) {
  const allowed = creating ? ['name', 'email', 'phone', 'role'] : ['name', 'email', 'phone'];
  if (Object.keys(body).some(key => !allowed.includes(key))) return null;

  const values: { name?: string; email?: string; phone?: string } = {};
  if (creating || body.name !== undefined) {
    if (typeof body.name !== 'string' || body.name.trim().length < 2 || body.name.trim().length > 100) return null;
    values.name = body.name.trim();
  }
  if (creating || body.email !== undefined) {
    if (typeof body.email !== 'string' || body.email.trim().length > 254 || !isValidEmail(body.email)) return null;
    values.email = body.email.trim().toLowerCase();
  }
  if (body.phone !== undefined) {
    if (typeof body.phone !== 'string') return null;
    values.phone = body.phone.trim();
    if (values.phone && (!/^[+\d\s()-]{7,20}$/.test(values.phone) || values.phone.replace(/\D/g, '').length < 7)) return null;
  }
  return Object.keys(values).length ? values : null;
}

function writeError(res: Response, error: unknown) {
  // The unique email index also protects concurrent requests.
  if ((error as { code?: number })?.code === 11000) {
    res.status(409).json({ message: 'An account with this email already exists.' });
  } else {
    res.status(500).json({ message: 'Unable to save user details.' });
  }
}

router.post('/', async (req: AuthRequest, res) => {
  const body = req.body ?? {};
  const values = contactFields(body, true);
  if (!values || !['tenant', 'owner', 'agent'].includes(body.role)) {
    res.status(400).json({ message: 'Check the name, email, phone and permitted role.' });
    return;
  }
  try {
    const user = await User.create({
      ...values, role: body.role,
      // Hashed by the User save hook. Only the existing password reset flow can set a known password.
      password: randomBytes(32).toString('hex'),
      adminHistory: [{ action: 'created', actor: req.user!.id, fields: [...Object.keys(values), 'role'], at: new Date() }],
    });
    res.status(201).json({ user: summary(user), passwordSetup: 'reset-required' });
  } catch (error) {
    writeError(res, error);
  }
});

router.patch('/:id', async (req: AuthRequest, res) => {
  const values = contactFields(req.body ?? {}, false);
  if (!isObjectIdOrHexString(req.params.id) || !values) {
    res.status(400).json({ message: 'Provide a valid user ID and contact details only.' });
    return;
  }
  try {
    const current = await User.findById(req.params.id).select('name email phone role');
    if (!current) {
      res.status(404).json({ message: 'User not found.' });
      return;
    }
    const changes = Object.fromEntries(Object.entries(values).filter(([key, value]) =>
      value !== (current[key as keyof typeof values] ?? '')));
    if (!Object.keys(changes).length) {
      res.status(400).json({ message: 'No changes to save.' });
      return;
    }
    if (changes.email && current.role === 'admin') {
      res.status(403).json({ message: 'Administrator recovery emails cannot be changed here.' });
      return;
    }
    const user = await User.findOneAndUpdate(
      { _id: req.params.id, role: current.role, email: current.email },
      {
        $set: changes,
        ...(changes.email && {
          $inc: { tokenVersion: 1 },
          $unset: { resetPasswordTokenHash: 1, resetPasswordExpiresAt: 1 },
        }),
        $push: { adminHistory: { action: 'updated', actor: req.user!.id, fields: Object.keys(changes), at: new Date() } },
      },
      { new: true, runValidators: true }
    ).select(fields + ' phone');
    if (!user) {
      res.status(409).json({ message: 'Account changed. Reopen it and try again.' });
      return;
    }
    res.json({ user: { ...summary(user), phone: user.phone } });
  } catch (error) {
    writeError(res, error);
  }
});

router.patch('/:id/status', async (req: AuthRequest, res) => {
  const { action, reason } = req.body ?? {};
  const id = String(req.params.id).toLowerCase();
  if (!isObjectIdOrHexString(id) || !['activate', 'suspend', 'restore'].includes(action)) {
    res.status(400).json({ message: 'Invalid account or status action.' });
    return;
  }
  const suspending = action === 'suspend';
  if (suspending && id === req.user!.id.toLowerCase()) {
    res.status(403).json({ message: 'You cannot suspend your own account.' });
    return;
  }
  if ((reason !== undefined && (typeof reason !== 'string' || reason.length > 1000)) ||
      (suspending && !reason?.trim())) {
    res.status(400).json({ message: 'Provide a suspension reason of up to 1,000 characters.' });
    return;
  }

  const at = new Date();
  const previousStatus = suspending ? 'active' : action === 'restore' ? 'suspended' : 'inactive';
  const entry = {
    action, actor: req.user!.id, at, previousStatus,
    newStatus: suspending ? 'suspended' : 'active',
    fields: ['isActive', 'suspendedAt'],
    reason: reason?.trim() || (action === 'restore' ? 'Access restored by admin' : 'Account activated by admin'),
  };
  try {
    // Match the source state in the same write as session revocation and the audit entry.
    const target = suspending ? await User.findById(id).select('role') : null;
    if (suspending && !target) {
      res.status(404).json({ message: 'User not found.' });
      return;
    }
    const user = await withAdminGuard(target?.role === 'admin', req.user!.id, async session =>
      User.findOneAndUpdate(
        { _id: id, ...(target && { role: target.role }),
          isActive: suspending, suspendedAt: action === 'restore' ? { $ne: null } : null },
        {
          $set: { isActive: !suspending, ...(suspending && { suspendedAt: at }) },
          $unset: { resetPasswordTokenHash: 1, resetPasswordExpiresAt: 1, ...(!suspending && { suspendedAt: 1 }) },
          $inc: { tokenVersion: 1 },
          $push: { adminHistory: entry },
        },
        { new: true, runValidators: true, session }
      ).select(fields)
    );
    if (!user) {
      if (!await User.exists({ _id: id })) {
        res.status(404).json({ message: 'User not found.' });
        return;
      }
      res.status(409).json({ message: 'This action no longer applies. Reopen the account to check its status.' });
      return;
    }
    res.json({ user: summary(user) });
  } catch {
    res.status(500).json({ message: 'Unable to update account status.' });
  }
});

export default router;
