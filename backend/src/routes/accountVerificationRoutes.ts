import { Router, type Response } from 'express';
import multer from 'multer';
import { isObjectIdOrHexString } from 'mongoose';
import { authorize, protect, requirePermission, type AuthRequest } from '../middleware/auth.js';
import { User, type IUser } from '../models/User.js';

type VerificationRole = 'owner' | 'agent';

// PR 10 submissions predate role tagging and belong to owners.
function otherRole(role: VerificationRole) {
  return role === 'agent' ? { verificationRole: { $ne: 'agent' } } : { verificationRole: 'agent' };
}

// Keep identity documents out of the public property image directory.
const receiveDocuments = multer({
  storage: multer.memoryStorage(),
  limits: { files: 3, fileSize: 3 * 1024 * 1024, fields: 0 },
}).array('documents', 3);

function validDocument({ buffer, mimetype }: Express.Multer.File) {
  if (mimetype === 'application/pdf') return buffer.subarray(0, 5).equals(Buffer.from('%PDF-'));
  if (mimetype === 'image/jpeg') return buffer.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'));
  return mimetype === 'image/png' && buffer.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'));
}

export function submitVerification(role: VerificationRole) {
  return [protect, authorize(role), (req: AuthRequest, res: Response) => {
    receiveDocuments(req, res, async error => {
      const files = req.files;
      if (error || !Array.isArray(files) || !files.length || !files.every(validDocument)) {
        res.status(400).json({ message: 'Submit 1–3 PDF, JPEG or PNG documents up to 3 MB each.' });
        return;
      }
      try {
        const result = await User.updateOne(
          {
            _id: req.user!.id, role, isActive: true,
            $or: [{ verificationStatus: { $in: [null, 'rejected'] } }, otherRole(role)],
          },
          { $set: {
            verificationRole: role,
            verificationStatus: 'pending',
            verificationSubmittedAt: new Date(),
            verificationDocuments: files.map(file => ({ contentType: file.mimetype, data: file.buffer })),
          } },
          { runValidators: true }
        );
        if (!result.matchedCount) {
          res.status(409).json({ message: 'This account cannot submit another verification request.' });
          return;
        }
        res.status(201).json({ status: 'pending' });
      } catch {
        res.status(500).json({ message: 'Unable to submit verification documents.' });
      }
    });
  }];
}

export function verificationQueue(role: VerificationRole) {
  const router = Router();
  router.use(protect, authorize('admin'), requirePermission('users:manage'));
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    next();
  });

  const fields = 'name email verificationRole verificationStatus verificationSubmittedAt';
  const current = role === 'agent' ? { verificationRole: 'agent' } : { verificationRole: { $ne: 'agent' } };
  const matches = (user: IUser) => (user.verificationRole ?? 'owner') === role;
  function summary(user: IUser) {
    return {
      id: user.id, name: user.name, email: user.email,
      status: matches(user) ? user.verificationStatus ?? 'not_submitted' : 'not_submitted',
      submittedAt: matches(user) ? user.verificationSubmittedAt : undefined,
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
      role,
      ...(status === 'not_submitted'
        ? { $and: [{ $or: [{ verificationStatus: null }, otherRole(role)] }] }
        : status && { ...current, verificationStatus: status }),
      ...(search.trim() && { $or: [{ name: term }, { email: term }] }),
    };
    try {
      const [users, total, groups] = await Promise.all([
        User.find(filter).select(fields).sort({ verificationSubmittedAt: -1, _id: -1 })
          .skip((Number(page) - 1) * limit).limit(limit),
        User.countDocuments(filter),
        User.aggregate<{ _id: IUser['verificationStatus']; count: number }>([
          { $match: { role } },
          { $group: { _id: { $cond: [
            { $eq: [{ $ifNull: ['$verificationRole', 'owner'] }, role] }, '$verificationStatus', null,
          ] }, count: { $sum: 1 } } },
        ]),
      ]);
      const counts = { total: 0, pending: 0, verified: 0, rejected: 0 };
      for (const group of groups) {
        counts.total += group.count;
        if (group._id) counts[group._id] = group.count;
      }
      res.json({ [role + 's']: users.map(summary), counts, total, totalPages: Math.ceil(total / limit) });
    } catch {
      res.status(500).json({ message: 'Unable to load account verifications.' });
    }
  });

  router.param('id', (_req, res, next, id) => {
    if (!isObjectIdOrHexString(id)) {
      res.status(400).json({ message: 'Invalid account ID.' });
      return;
    }
    next();
  });

  router.get('/:id', async (req, res) => {
    try {
      const account = await User.findOne({ _id: req.params.id, role })
        .select(fields + ' phone address createdAt verificationDocuments verificationReviews');
      if (!account) {
        res.status(404).json({ message: 'Account not found.' });
        return;
      }
      res.json({
        ...summary(account), phone: account.phone, address: account.address, createdAt: account.createdAt,
        documents: (matches(account) ? account.verificationDocuments ?? [] : []).map(doc => ({
          contentType: doc.contentType, data: doc.data.toString('base64'),
        })),
        reviews: (account.verificationReviews ?? []).filter(review => (review.role ?? 'owner') === role),
      });
    } catch {
      res.status(500).json({ message: 'Unable to load account details.' });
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
        { _id: req.params.id, role, ...current, verificationStatus: 'pending',
          verificationSubmittedAt: submission, 'verificationDocuments.0': { $exists: true } },
        {
          $set: { verificationStatus: decision },
          $push: { verificationReviews: {
            role, reviewer: req.user!.id, decision, reason: reason?.trim() || undefined,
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
  return router;
}
