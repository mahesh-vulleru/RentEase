import { Router } from 'express';
import { isObjectIdOrHexString } from 'mongoose';
import { authorize, protect, type AuthRequest } from '../middleware/auth.js';
import { Property } from '../models/Property.js';

const router = Router();
router.use(protect, authorize('admin'));

router.get('/', async (req, res) => {
  const { status = 'pending', search = '', type, page = '1' } = req.query;
  const limit = 10;
  if ((status !== 'pending' && status !== 'approved' && status !== 'rejected') ||
      typeof page !== 'string' || !/^[1-9]\d{0,6}$/.test(page) ||
      typeof search !== 'string' || search.length > 100 ||
      (type !== undefined && (typeof type !== 'string' || !Property.schema.path('type').options.enum.includes(type)))) {
    res.status(400).json({ message: 'Invalid verification filters.' });
    return;
  }

  const term = new RegExp(search.trim().replace(/[.*+?^$(){}|[\]\\]/g, '\\$&'), 'i');
  const filter = {
    ...(status === 'pending' ? { status: 'pending_approval' } : { decision: status }),
    ...(type && { type }),
    ...(search.trim() && { $or: [{ title: term }, { 'address.city': term }, { 'address.street': term }] }),
  };
  try {
    const [properties, total] = await Promise.all([
      Property.find(filter)
        .select('+decision +reviewedBy +reviewedAt +rejectionReason')
        .populate('owner', 'name email phone')
        .populate('reviewedBy', 'name')
        .sort(status === 'pending' ? { createdAt: 1, _id: 1 } : { reviewedAt: -1, _id: -1 })
        .skip((Number(page) - 1) * limit).limit(limit).lean(),
      Property.countDocuments(filter),
    ]);
    res.json({ properties, total, totalPages: Math.ceil(total / limit) });
  } catch {
    res.status(500).json({ message: 'Unable to load the verification queue.' });
  }
});

router.patch('/:id/verification', async (req: AuthRequest, res) => {
  const { decision, reason, updatedAt } = req.body ?? {};
  if (!isObjectIdOrHexString(req.params.id) || (decision !== 'approved' && decision !== 'rejected') ||
      typeof updatedAt !== 'string' || !Number.isFinite(Date.parse(updatedAt))) {
    res.status(400).json({ message: 'Invalid property, decision or listing version.' });
    return;
  }
  if (decision === 'rejected' && (typeof reason !== 'string' || !reason.trim() || reason.length > 1000)) {
    res.status(400).json({ message: 'Provide a rejection reason of up to 1,000 characters.' });
    return;
  }

  try {
    // Check both the decision and the exact version displayed to the reviewer.
    const result = await Property.updateOne(
      { _id: req.params.id, status: 'pending_approval', updatedAt: new Date(updatedAt) },
      { $set: {
        status: decision === 'approved' ? 'available' : 'rejected',
        decision,
        reviewedBy: req.user!.id,
        reviewedAt: new Date(),
        ...(decision === 'rejected' && { rejectionReason: reason.trim() }),
      } },
      { runValidators: true }
    );
    if (!result.matchedCount) {
      res.status(409).json({ message: 'Listing changed or no longer pending. Refresh the queue and review again.' });
      return;
    }
    res.json({ decision });
  } catch {
    res.status(500).json({ message: 'Unable to save this decision.' });
  }
});

export default router;
