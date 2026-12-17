import { Router } from 'express';
import { isObjectIdOrHexString } from 'mongoose';
import { authorize, protect, requirePermission, type AuthRequest } from '../middleware/auth.js';
import { User, type IUser } from '../models/User.js';

const router = Router();
router.use(protect, authorize('admin'), requirePermission('users:manage'));
router.use((_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

const fields = 'name email verificationStatus verificationSubmittedAt';
function summary(user: IUser) {
  return {
    id: user.id, name: user.name, email: user.email,
    status: user.verificationStatus ?? 'not_submitted', submittedAt: user.verificationSubmittedAt,
  };
}

router.get('/', async (req, res) => {
  const { status, search = '', page = '1' } = req.query;
  const limit = 10;
  if (typeof page !== 'string' || !/^[1-9]\d{0,6}$/.test(page) ||
      typeof search !== 'string' || search.length > 100 ||
      (status !== undefined && (typeof status !== 'string' ||
        !['pending', 'verified', 'rejected', 'not_submitted'].includes(status)))) {
    res.status(400).json({ message: 'Invalid search, status or page.' });
    return;
  }

  const term = new RegExp(search.trim().replace(/[.*+?^$(){}|[\]\\]/g, '\\$&'), 'i');
  const filter = {
    role: 'owner',
    ...(status && { verificationStatus: status === 'not_submitted' ? null : status }),
    ...(search.trim() && { $or: [{ name: term }, { email: term }] }),
  };
  try {
    const [owners, total, groups] = await Promise.all([
      User.find(filter).select(fields).sort({ verificationSubmittedAt: -1, _id: -1 })
        .skip((Number(page) - 1) * limit).limit(limit),
      User.countDocuments(filter),
      User.aggregate<{ _id: IUser['verificationStatus']; count: number }>([
        { $match: { role: 'owner' } },
        { $group: { _id: '$verificationStatus', count: { $sum: 1 } } },
      ]),
    ]);
    const counts = { total: 0, pending: 0, verified: 0, rejected: 0 };
    for (const group of groups) {
      counts.total += group.count;
      if (group._id) counts[group._id] = group.count;
    }
    res.json({ owners: owners.map(summary), counts, total, totalPages: Math.ceil(total / limit) });
  } catch {
    res.status(500).json({ message: 'Unable to load owner verifications.' });
  }
});

router.param('id', (_req, res, next, id) => {
  if (!isObjectIdOrHexString(id)) {
    res.status(400).json({ message: 'Invalid owner ID.' });
    return;
  }
  next();
});

router.get('/:id', async (req, res) => {
  try {
    const owner = await User.findOne({ _id: req.params.id, role: 'owner' })
      .select(fields + ' phone address createdAt verificationDocuments verificationReviews');
    if (!owner) {
      res.status(404).json({ message: 'Owner not found.' });
      return;
    }
    res.json({
      ...summary(owner), phone: owner.phone, address: owner.address, createdAt: owner.createdAt,
      documents: (owner.verificationDocuments ?? []).map(doc => ({
        contentType: doc.contentType, data: doc.data.toString('base64'),
      })),
      reviews: owner.verificationReviews ?? [],
    });
  } catch {
    res.status(500).json({ message: 'Unable to load owner details.' });
  }
});

router.patch('/:id', async (req: AuthRequest, res) => {
  const { decision, reason, submittedAt } = req.body ?? {};
  if ((decision !== 'verified' && decision !== 'rejected') ||
      typeof submittedAt !== 'string' || !Number.isFinite(Date.parse(submittedAt))) {
    res.status(400).json({ message: 'Invalid decision or submission date.' });
    return;
  }
  if ((reason !== undefined && (typeof reason !== 'string' || reason.length > 1000)) ||
      (decision === 'rejected' && !reason?.trim())) {
    res.status(400).json({ message: 'Enter a rejection reason of up to 1,000 characters.' });
    return;
  }
  const submission = new Date(submittedAt);
  try {
    const result = await User.updateOne(
      { _id: req.params.id, role: 'owner', verificationStatus: 'pending',
        verificationSubmittedAt: submission, 'verificationDocuments.0': { $exists: true } },
      {
        $set: { verificationStatus: decision },
        $push: { verificationReviews: {
          reviewer: req.user!.id, decision, reason: reason?.trim() || undefined,
          submittedAt: submission, reviewedAt: new Date(),
        } },
      },
      { runValidators: true }
    );
    if (!result.matchedCount) {
      res.status(409).json({ message: 'This submission is no longer available for review. Refresh the queue.' });
      return;
    }
    res.json({ status: decision });
  } catch {
    res.status(500).json({ message: 'Unable to save the verification decision.' });
  }
});

export default router;
