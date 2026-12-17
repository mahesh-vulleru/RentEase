import { Router } from 'express';
import { isObjectIdOrHexString } from 'mongoose';
import { authorize, protect, requirePermission, type AuthRequest } from '../middleware/auth.js';
import { Lead } from '../models/Lead.js';
import { TenantMessage } from '../models/TenantMessage.js';
import { User } from '../models/User.js';
import { Visit } from '../models/Visit.js';

const router = Router();
router.use(protect, authorize('admin'), requirePermission('users:manage'));
router.use((_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

router.param('id', (_req, res, next, id) => {
  if (!isObjectIdOrHexString(id)) {
    res.status(400).json({ message: 'Invalid tenant ID.' });
    return;
  }
  next();
});

router.get('/:id', async (req, res) => {
  const { section = 'issues', page = '1' } = req.query;
  if (typeof section !== 'string' || !['issues', 'bookings', 'enquiries', 'notes'].includes(section) ||
      typeof page !== 'string' || !/^[1-9]\d{0,6}$/.test(page)) {
    res.status(400).json({ message: 'Invalid support section or page.' });
    return;
  }
  const limit = 10;
  const offset = (Number(page) - 1) * limit;
  const sort = { createdAt: -1, _id: -1 } as const;
  try {
    const tenant = await User.findOne({ _id: req.params.id, role: 'tenant' })
      .select('name email phone createdAt isActive suspendedAt' + (section === 'notes' ? ' adminHistory' : ''));
    if (!tenant) {
      res.status(404).json({ message: 'Tenant not found.' });
      return;
    }
    const { id, name, email, phone, createdAt, isActive, suspendedAt } = tenant;
    let items: unknown[];
    if (section === 'issues') {
      items = await TenantMessage.find({ tenant: id })
        .select('subject category message status createdAt supportHistory')
        .sort(sort).skip(offset).limit(limit + 1).lean();
    } else if (section === 'notes') {
      items = (tenant.adminHistory ?? []).filter(entry => entry.action === 'supportNote')
        .reverse().slice(offset, offset + limit + 1)
        .map(({ actor, reason, at }) => ({ actor, note: reason, at }));
    } else if (section === 'bookings') {
      items = await Visit.find({ tenantEmail: email })
        .select('property visitDate timeSlot status createdAt')
        .populate('property', 'title').sort(sort).skip(offset).limit(limit + 1).lean();
    } else {
      items = await Lead.find({ email })
        .select('interestedProperty status createdAt source')
        .populate('interestedProperty', 'title').sort(sort).skip(offset).limit(limit + 1).lean();
    }
    res.json({
      tenant: { id, name, email, phone, createdAt, isActive, suspendedAt },
      section, items: items.slice(0, limit), hasMore: items.length > limit,
    });
  } catch {
    res.status(500).json({ message: 'Unable to load tenant support details.' });
  }
});

router.post('/:id/notes', async (req: AuthRequest, res) => {
  const { note } = req.body ?? {};
  if (typeof note !== 'string' || !note.trim() || note.length > 1000) {
    res.status(400).json({ message: 'Enter an internal note of up to 1,000 characters.' });
    return;
  }
  try {
    const result = await User.updateOne(
      { _id: req.params.id, role: 'tenant' },
      { $push: { adminHistory: {
        action: 'supportNote', actor: req.user!.id, reason: note.trim(), at: new Date(), fields: [],
      } } },
      { runValidators: true }
    );
    if (!result.matchedCount) {
      res.status(404).json({ message: 'Tenant not found.' });
      return;
    }
    res.status(201).json({ message: 'Internal note added.' });
  } catch {
    res.status(500).json({ message: 'Unable to add the internal note.' });
  }
});

router.patch('/:id/issues/:issueId', async (req: AuthRequest, res) => {
  const { previousStatus, status, note } = req.body ?? {};
  const valid = (status === 'acknowledged' && (previousStatus === 'sent' || previousStatus === 'resolved')) ||
    (status === 'resolved' && (previousStatus === 'sent' || previousStatus === 'acknowledged'));
  if (!isObjectIdOrHexString(req.params.issueId) || !valid) {
    res.status(400).json({ message: 'Invalid issue or status change.' });
    return;
  }
  if ((note !== undefined && (typeof note !== 'string' || note.length > 1000)) ||
      (status === 'resolved' && !note?.trim())) {
    res.status(400).json({ message: 'Provide a resolution note of up to 1,000 characters.' });
    return;
  }
  try {
    if (!await User.exists({ _id: req.params.id, role: 'tenant' })) {
      res.status(404).json({ message: 'Tenant not found.' });
      return;
    }
    const result = await TenantMessage.updateOne(
      { _id: req.params.issueId, tenant: req.params.id, status: previousStatus },
      {
        $set: { status },
        $push: { supportHistory: {
          actor: req.user!.id, at: new Date(), previousStatus, status, note: note?.trim() || undefined,
        } },
      },
      { runValidators: true }
    );
    if (!result.matchedCount) {
      res.status(409).json({ message: 'Issue unavailable or already changed. Refresh and try again.' });
      return;
    }
    res.json({ message: 'Issue status updated.' });
  } catch {
    res.status(500).json({ message: 'Unable to update the support issue.' });
  }
});

export default router;
