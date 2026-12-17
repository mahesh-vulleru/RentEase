import { Router } from 'express';
import { isObjectIdOrHexString, type PipelineStage } from 'mongoose';
import { requirePermission, type AuthRequest } from '../middleware/auth.js';
import { Property, REPORT_ACTIONS, REPORT_STATUSES } from '../models/Property.js';
import { User } from '../models/User.js';

// Mounted under the authenticated admin property router.
const router = Router();
router.use(requirePermission('properties:write'));
router.use((_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

router.get('/', async (req, res) => {
  const { search = '', status, page = '1' } = req.query;
  if (typeof search !== 'string' || search.length > 100 ||
      typeof page !== 'string' || !/^[1-9]\d{0,6}$/.test(page) ||
      (status !== undefined && !REPORT_STATUSES.some(value => value === status))) {
    res.status(400).json({ message: 'Invalid report filters or page.' });
    return;
  }

  const limit = 10;
  const match: Record<string, unknown> = {};
  if (status) match.status = status;
  if (search.trim()) {
    const term = new RegExp(search.trim().replace(/[.*+?^$(){}|[\]\\]/g, '\\$&'), 'i');
    match.$or = [{ title: term }, { owner: term }, { reason: term }];
  }
  const filtered: PipelineStage.Match = { $match: match };
  try {
    const [result] = await Property.aggregate([
      { $match: { 'reports.0': { $exists: true } } },
      { $lookup: {
        from: User.collection.name, localField: 'owner', foreignField: '_id',
        pipeline: [{ $project: { name: 1, _id: 0 } }], as: 'owner',
      } },
      { $unwind: '$reports' },
      // Aggregation bypasses schema select defaults. Never project the reporter.
      { $project: {
        _id: '$reports._id', propertyId: '$_id', title: 1, address: 1,
        owner: { $arrayElemAt: ['$owner.name', 0] }, listingStatus: '$status',
        reason: '$reports.reason', reportedAt: '$reports.reportedAt', status: '$reports.status',
        history: '$reports.history', heldBy: '$reportHold.report',
      } },
      { $facet: {
        counts: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
        matches: [filtered, { $count: 'total' }],
        reports: [filtered, { $sort: { reportedAt: -1, _id: -1 } },
          { $skip: (Number(page) - 1) * limit }, { $limit: limit }],
      } },
    ]);
    const counts = { total: 0, pending: 0, reviewed: 0, resolved: 0 };
    for (const group of result.counts) {
      counts[group._id as typeof REPORT_STATUSES[number]] = group.count;
      counts.total += group.count;
    }
    const total = result.matches[0]?.total ?? 0;
    res.json({ reports: result.reports, counts, total, totalPages: Math.ceil(total / limit) });
  } catch {
    res.status(500).json({ message: 'Unable to load property reports.' });
  }
});

router.patch('/:id', async (req: AuthRequest, res) => {
  const { action, reason, propertyId, previousStatus } = req.body ?? {};
  const id = String(req.params.id);
  if (!isObjectIdOrHexString(id) || !isObjectIdOrHexString(propertyId) ||
      !REPORT_ACTIONS.includes(action) || !REPORT_STATUSES.includes(previousStatus)) {
    res.status(400).json({ message: 'Invalid report or action.' });
    return;
  }
  if ((reason !== undefined && (typeof reason !== 'string' || reason.length > 1000)) ||
      (action === 'dismiss' && !reason?.trim())) {
    res.status(400).json({ message: 'Enter a dismissal reason of up to 1,000 characters.' });
    return;
  }
  if ((action === 'review' && previousStatus !== 'pending') ||
      (previousStatus === 'resolved' && action !== 'restore')) {
    res.status(409).json({ message: 'This action is not available for this report.' });
    return;
  }

  const status = action === 'resolve' || action === 'dismiss' ? 'resolved'
    : action === 'review' || action === 'hide' ? 'reviewed' : previousStatus;
  const filter: Record<string, unknown> = {
    _id: propertyId, reports: { $elemMatch: { _id: id, status: previousStatus } },
  };
  const changes: Record<string, unknown> = { 'reports.$.status': status };
  try {
    if (action === 'dismiss') filter['reportHold.report'] = { $ne: id };
    if (action === 'hide' || action === 'restore') {
      const property = await Property.findOne(filter).select('status availability updatedAt reportHold');
      if (!property) {
        res.status(409).json({ message: 'The report has changed. Refresh and try again.' });
        return;
      }
      filter.updatedAt = property.updatedAt;
      filter.status = property.status;
      if (action === 'hide') {
        if (property.reportHold || !['available', 'rented', 'maintenance'].includes(property.status)) {
          res.status(409).json({ message: 'This listing cannot be hidden.' });
          return;
        }
        filter.reportHold = null;
        changes.reportHold = {
          report: id, status: property.status, isAvailable: property.availability?.isAvailable ?? property.status === 'available',
        };
        changes.status = 'archived';
        changes['availability.isAvailable'] = false;
      } else {
        const hold = property.reportHold;
        if (property.status !== 'archived' || hold?.report.toString() !== id) {
          res.status(409).json({ message: 'Only the report that hid this listing can restore it.' });
          return;
        }
        filter['reportHold.report'] = id;
        changes.status = hold.status;
        changes['availability.isAvailable'] = hold.isAvailable;
      }
    }
    const result = await Property.updateOne(filter, {
      $set: changes,
      ...(action === 'restore' && { $unset: { reportHold: 1 } }),
      $push: { 'reports.$.history': {
        actor: req.user!.id, action, previousStatus, status, reason: reason?.trim() || undefined, at: new Date(),
      } },
    }, { runValidators: true });
    if (!result.matchedCount) {
      res.status(409).json({ message: 'Report changed or listing still hidden. Refresh before continuing.' });
      return;
    }
    res.json({ status });
  } catch {
    res.status(500).json({ message: 'Unable to update the property report.' });
  }
});

export default router;
