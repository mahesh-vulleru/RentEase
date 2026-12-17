import { Router } from 'express';
import { isObjectIdOrHexString, type PipelineStage } from 'mongoose';
import { authorize, protect, type AuthRequest } from '../middleware/auth.js';
import { Property, PROPERTY_TYPES } from '../models/Property.js';
import { User } from '../models/User.js';
import reportRoutes from './propertyReportRoutes.js';

const router = Router();
router.use(protect, authorize('admin'));
router.use('/reports', reportRoutes);

const sorts = {
  newest: { createdAt: -1, _id: -1 },
  oldest: { createdAt: 1, _id: 1 },
  rent_asc: { monthlyRent: 1, _id: 1 },
  rent_desc: { monthlyRent: -1, _id: -1 },
} as const;

function validType(type: unknown) {
  return type === undefined || PROPERTY_TYPES.some(value => value === type);
}

router.get('/directory', async (req, res) => {
  const { search = '', type, availability, verification, sort = 'newest', page = '1', limit = '10' } = req.query;
  if (typeof search !== 'string' || search.length > 100 || !validType(type) ||
      typeof page !== 'string' || !/^[1-9]\d{0,6}$/.test(page) ||
      typeof limit !== 'string' || !/^(?:[1-9]|[1-4]\d|50)$/.test(limit) ||
      typeof sort !== 'string' || !Object.prototype.hasOwnProperty.call(sorts, sort) ||
      (availability !== undefined && (typeof availability !== 'string' ||
        !['available', 'occupied', 'unavailable'].includes(availability))) ||
      (verification !== undefined && (typeof verification !== 'string' ||
        !['pending', 'approved', 'rejected', 'not_recorded'].includes(verification)))) {
    res.status(400).json({ message: 'Invalid directory filters, sort or pagination.' });
    return;
  }

  const match = {
    ...(type && { type }),
    ...(availability && { availabilityLabel: availability }),
    ...(verification && { verification }),
  };
  const ownerLookup: PipelineStage.Lookup = {
    $lookup: {
      from: User.collection.name, localField: 'owner', foreignField: '_id',
      pipeline: [{ $project: { _id: 0, name: 1, email: 1 } }], as: 'owner',
    },
  };
  const ownerStages: PipelineStage.FacetPipelineStage[] = [
    ownerLookup, { $set: { owner: { $arrayElemAt: ['$owner', 0] } } },
  ];
  const filtered: PipelineStage.FacetPipelineStage[] = [{ $match: match }];
  if (search.trim()) {
    const term = new RegExp(search.trim().replace(/[.*+?^$(){}|[\]\\]/g, '\\$&'), 'i');
    const paths = ['title', 'owner.name', 'owner.email', 'address.street', 'address.city',
      'address.state', 'address.zipCode', 'address.country'];
    filtered.push(...ownerStages, { $match: { $or: paths.map(path => ({ [path]: term })) } });
  }
  try {
    const [result] = await Property.aggregate([
      { $set: {
        monthlyRent: { $ifNull: ['$monthlyRent', '$price'] },
        availabilityLabel: { $switch: {
          branches: [
            { case: { $eq: ['$status', 'rented'] }, then: 'occupied' },
            { case: { $and: [{ $eq: ['$status', 'available'] },
              { $ne: ['$availability.isAvailable', false] }] }, then: 'available' },
          ],
          default: 'unavailable',
        } },
        // Legacy properties can have a listing status without a recorded review.
        verification: { $switch: {
          branches: [
            { case: { $eq: ['$status', 'pending_approval'] }, then: 'pending' },
            { case: { $eq: ['$status', 'rejected'] }, then: 'rejected' },
            { case: { $in: ['$decision', ['approved', 'rejected']] }, then: '$decision' },
          ],
          default: 'not_recorded',
        } },
      } },
      { $facet: {
        counts: [{ $group: {
          _id: null, total: { $sum: 1 },
          available: { $sum: { $cond: [{ $eq: ['$availabilityLabel', 'available'] }, 1, 0] } },
          occupied: { $sum: { $cond: [{ $eq: ['$availabilityLabel', 'occupied'] }, 1, 0] } },
          pending: { $sum: { $cond: [{ $eq: ['$verification', 'pending'] }, 1, 0] } },
        } }, { $project: { _id: 0 } }],
        matches: [...filtered, { $count: 'total' }],
        properties: [
          ...filtered, { $sort: sorts[sort as keyof typeof sorts] },
          { $skip: (Number(page) - 1) * Number(limit) }, { $limit: Number(limit) },
          ...(search.trim() ? [] : ownerStages),
          { $project: {
            title: 1, type: 1, address: 1, monthlyRent: 1, status: 1, availabilityLabel: 1,
            verification: 1, owner: 1, images: 1, createdAt: 1, description: 1, amenities: 1,
            bedrooms: 1, bathrooms: 1, areaSqFt: 1, securityDeposit: 1,
          } },
        ],
      } },
    ]);
    const total = result.matches[0]?.total ?? 0;
    res.json({
      counts: result.counts[0] ?? { total: 0, available: 0, occupied: 0, pending: 0 },
      properties: result.properties, total, totalPages: Math.ceil(total / Number(limit)),
    });
  } catch {
    res.status(500).json({ message: 'Unable to load the property directory.' });
  }
});

router.get('/', async (req, res) => {
  const { status = 'pending', search = '', type, page = '1' } = req.query;
  const limit = 10;
  if ((status !== 'pending' && status !== 'approved' && status !== 'rejected') ||
      typeof page !== 'string' || !/^[1-9]\d{0,6}$/.test(page) ||
      typeof search !== 'string' || search.length > 100 ||
      !validType(type)) {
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
