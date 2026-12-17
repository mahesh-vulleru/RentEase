import { Router, type Response } from 'express';
import { isObjectIdOrHexString } from 'mongoose';
import { authorize, protect, type AuthRequest } from '../middleware/auth.js';
import { Property } from '../models/Property.js';
import { Visit, type VisitStatus } from '../models/Visit.js';

const router = Router();
router.use(protect, authorize('admin'));

const property = { path: 'property', select: 'title owner', populate: { path: 'owner', select: 'name' } };
const fields = 'tenantName property createdAt visitDate timeSlot status';

function validDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

router.get('/', async (req, res) => {
  const { page = '1', limit = '10', status, search = '', from, to } = req.query;
  if (typeof page !== 'string' || !/^[1-9]\d{0,6}$/.test(page) ||
      typeof limit !== 'string' || !/^[1-9]\d?$|^100$/.test(limit) ||
      typeof search !== 'string' || search.length > 100 ||
      (status !== undefined && (typeof status !== 'string' || !Visit.schema.path('status').options.enum.includes(status))) ||
      (from !== undefined && !validDate(from)) || (to !== undefined && !validDate(to)) ||
      (from && to && from > to)) {
    res.status(400).json({ message: 'Invalid booking filters or pagination.' });
    return;
  }

  try {
    const filter: Record<string, unknown> = {};
    if (from || to) {
      filter.createdAt = {
        ...(from && { $gte: new Date(from) }),
        ...(to && { $lt: new Date(Date.parse(to) + 86400000) }),
      };
    }
    const term = search.trim();
    if (term) {
      const literal = new RegExp(term.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&'), 'i');
      const ids = await Property.distinct('_id', { title: literal });
      filter.$or = [
        { tenantName: literal }, { tenantEmail: literal }, { property: { $in: ids } },
        { $expr: { $regexMatch: { input: { $toString: '$_id' }, regex: literal } } },
      ];
    }

    // Keep all status counts visible while narrowing the table to one status.
    const [bookings, groups] = await Promise.all([
      Visit.find(status ? { ...filter, status } : filter)
        .select(fields).populate(property).sort({ createdAt: -1, _id: -1 })
        .skip((Number(page) - 1) * Number(limit)).limit(Number(limit)).lean(),
      Visit.aggregate<{ _id: VisitStatus; count: number }>([
        { $match: filter }, { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
    ]);
    const counts = { Pending: 0, Confirmed: 0, Completed: 0, Cancelled: 0 };
    for (const group of groups) counts[group._id] = group.count;
    const total = status ? counts[status as VisitStatus] : Object.values(counts).reduce((a, b) => a + b, 0);
    res.json({ bookings, counts, total, page: Number(page), totalPages: Math.ceil(total / Number(limit)) });
  } catch {
    res.status(500).json({ message: 'Unable to load visit bookings.' });
  }
});

router.get('/:id', async (req, res) => {
  if (!isObjectIdOrHexString(req.params.id)) {
    res.status(400).json({ message: 'Invalid booking ID.' });
    return;
  }
  try {
    const booking = await Visit.findById(req.params.id)
      .select(fields + ' tenantEmail tenantPhone notes history')
      .populate(property).populate('history.changedBy', 'name').lean();
    if (!booking) {
      res.status(404).json({ message: 'Visit booking not found.' });
      return;
    }
    res.json({ booking });
  } catch {
    res.status(500).json({ message: 'Unable to load visit booking details.' });
  }
});

const transitions: Record<VisitStatus, readonly VisitStatus[]> = {
  Pending: ['Confirmed', 'Cancelled'],
  Confirmed: ['Completed', 'Cancelled'],
  Completed: [],
  Cancelled: [],
};

function changeStatus(cancel: boolean) {
  return async (req: AuthRequest, res: Response) => {
    const { status, reason, previousStatus } = req.body ?? {};
    const next = cancel ? 'Cancelled' : status;
    if (!isObjectIdOrHexString(req.params.id) ||
        (!cancel && status !== 'Confirmed' && status !== 'Completed') ||
        (cancel && status !== undefined && status !== 'Cancelled')) {
      res.status(400).json({ message: 'Invalid booking ID or target status.' });
      return;
    }
    if ((reason !== undefined && (typeof reason !== 'string' || reason.length > 1000)) ||
        (cancel && !reason?.trim())) {
      res.status(400).json({ message: 'Provide a cancellation reason of up to 1,000 characters.' });
      return;
    }

    try {
      const visit = await Visit.findById(req.params.id).select('status property visitDate timeSlot').lean();
      if (!visit) {
        res.status(404).json({ message: 'Visit booking not found.' });
        return;
      }
      if ((previousStatus !== undefined && previousStatus !== visit.status) ||
          !transitions[visit.status].includes(next)) {
        res.status(409).json({ message: 'This action is unavailable for the current booking status.' });
        return;
      }
      const slot = { property: visit.property, visitDate: visit.visitDate, timeSlot: visit.timeSlot };
      if (next === 'Confirmed' && await Visit.exists({ ...slot, status: 'Confirmed', _id: { $ne: visit._id } })) {
        res.status(409).json({ message: 'Another visit is already confirmed for this slot.' });
        return;
      }

      const entry = {
        previousStatus: visit.status,
        status: next,
        changedBy: req.user!.id,
        changedAt: new Date(),
        note: reason?.trim() || 'Marked ' + next.toLowerCase() + ' by admin',
      };
      const result = await Visit.updateOne(
        { _id: visit._id, status: visit.status, ...slot },
        { $set: { status: next }, $push: { history: entry } },
        { runValidators: true }
      );
      if (!result.matchedCount) {
        res.status(409).json({ message: 'The visit changed. Review the latest details and try again.' });
        return;
      }
      res.json({ status: next });
    } catch (error) {
      if ((error as { code?: number }).code === 11000) {
        res.status(409).json({ message: 'Another visit is already confirmed for this slot.' });
        return;
      }
      res.status(500).json({ message: 'Unable to update this booking.' });
    }
  };
}

router.patch('/:id/status', changeStatus(false));
router.patch('/:id/cancel', changeStatus(true));

export default router;
