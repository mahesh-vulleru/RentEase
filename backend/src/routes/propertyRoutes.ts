import { Router, Response } from 'express';
import mongoose from 'mongoose';
import { authorize, AuthRequest, protect } from '../middleware/auth.js';
import { Property } from '../models/Property.js';
import { validateCreateProperty, validateUpdateProperty } from '../utils/propertyValidation.js';

const router = Router();

function containsProtectedFields(body: unknown) {
  return !body || typeof body !== 'object' || Array.isArray(body) ||
    Object.keys(body).some(key => key.startsWith('$') || key.includes('.') || key === 'reports' || key === 'reportHold');
}

router.post('/:id/reports', protect, async (req: AuthRequest, res) => {
  const { reason } = req.body ?? {};
  if (!isValidObjectId(req.params.id) || typeof reason !== 'string' || !reason.trim() || reason.length > 1000) {
    res.status(400).json({ message: 'Provide a valid listing and a reason of up to 1,000 characters.' });
    return;
  }
  try {
    const reporter = req.user!.id;
    const result = await Property.updateOne({
      _id: req.params.id, reportHold: null, status: { $ne: 'archived' },
      reports: { $not: { $elemMatch: { reporter, status: { $in: ['pending', 'reviewed'] } } } },
    }, { $push: { reports: { reporter, reason: reason.trim(), status: 'pending', reportedAt: new Date() } } },
    { runValidators: true });
    if (!result.matchedCount) {
      res.status(409).json({ message: 'Listing unavailable or already reported by you.' });
      return;
    }
    res.status(201).json({ message: 'Report submitted.' });
  } catch {
    res.status(500).json({ message: 'Unable to submit report.' });
  }
});

function isValidObjectId(id: string | string[]): boolean {
  return typeof id === 'string' && mongoose.Types.ObjectId.isValid(id);
}

function isPropertyOwnerOrAdmin(propertyOwnerId: mongoose.Types.ObjectId, user?: AuthRequest['user']): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  return propertyOwnerId.toString() === user.id;
}

router.get('/', async (req, res: Response) => {
  try {
    const { city, type, status, minPrice, maxPrice, minRent, maxRent, bedrooms, isAvailable, owner, search } =
      req.query;
    const filter: Record<string, unknown> = { reportHold: null };

    if (city) filter['address.city'] = new RegExp(String(city), 'i');
    if (type) filter.type = String(type);
    if (status) filter.status = String(status);
    if (owner && isValidObjectId(String(owner))) filter.owner = String(owner);
    if (bedrooms !== undefined) filter.bedrooms = { $gte: Number(bedrooms) };
    if (isAvailable !== undefined) filter['availability.isAvailable'] = String(isAvailable) === 'true';

    const min = minRent ?? minPrice;
    const max = maxRent ?? maxPrice;
    if (min !== undefined || max !== undefined) {
      filter.monthlyRent = {
        ...(min !== undefined ? { $gte: Number(min) } : {}),
        ...(max !== undefined ? { $lte: Number(max) } : {}),
      };
    }

    if (search) {
      const regex = new RegExp(String(search), 'i');
      filter.$or = [{ title: regex }, { description: regex }, { 'address.city': regex }];
    }

    const properties = await Property.find(filter)
      .populate('owner', 'name email')
      .populate('agent', 'name email')
      .sort({ createdAt: -1 });

    res.json({ properties });
  } catch (error) {
    res.status(500).json({ message: (error as Error).message });
  }
});

router.get('/:id', async (req, res: Response) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      res.status(400).json({ message: 'Invalid property ID' });
      return;
    }

    const property = await Property.findOne({ _id: req.params.id, reportHold: null })
      .populate('owner', 'name email phone')
      .populate('agent', 'name email phone');

    if (!property) {
      res.status(404).json({ message: 'Property not found' });
      return;
    }
    res.json({ property });
  } catch (error) {
    res.status(500).json({ message: (error as Error).message });
  }
});

router.post('/', protect, authorize('owner', 'agent', 'admin'), async (req: AuthRequest, res: Response) => {
  try {
    if (containsProtectedFields(req.body)) {
      res.status(400).json({ message: 'Invalid listing fields.' });
      return;
    }
    const validation = validateCreateProperty(req.body as Record<string, unknown>);
    if (!validation.valid) {
      res.status(400).json({ message: validation.errors.join('; '), errors: validation.errors });
      return;
    }

    const ownerId = req.user?.role === 'admin' && req.body.owner ? req.body.owner : req.user?.id;
    const property = await Property.create({
      ...req.body,
      owner: ownerId,
    });

    res.status(201).json({ property });
  } catch (error) {
    res.status(400).json({ message: (error as Error).message });
  }
});

router.put('/:id', protect, authorize('owner', 'agent', 'admin'), async (req: AuthRequest, res: Response) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      res.status(400).json({ message: 'Invalid property ID' });
      return;
    }

    const existing = await Property.findById(req.params.id);
    if (!existing) {
      res.status(404).json({ message: 'Property not found' });
      return;
    }

    if (!isPropertyOwnerOrAdmin(existing.owner, req.user)) {
      res.status(403).json({ message: 'Forbidden: you do not own this property' });
      return;
    }

    if (containsProtectedFields(req.body)) {
      res.status(400).json({ message: 'Invalid listing fields.' });
      return;
    }
    const validation = validateUpdateProperty(req.body as Record<string, unknown>);
    if (!validation.valid) {
      res.status(400).json({ message: validation.errors.join('; '), errors: validation.errors });
      return;
    }

    const updates = { ...req.body };
    if (req.user?.role !== 'admin') {
      delete updates.owner;
    }

    const property = await Property.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });
    if (!property) {
      res.status(409).json({ message: 'Listing unavailable for editing.' });
      return;
    }

    res.json({ property });
  } catch (error) {
    res.status(400).json({ message: (error as Error).message });
  }
});

router.patch('/:id/archive', protect, authorize('owner', 'admin'), async (req: AuthRequest, res: Response) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      res.status(400).json({ message: 'Invalid property ID' });
      return;
    }

    const existing = await Property.findById(req.params.id);
    if (!existing) {
      res.status(404).json({ message: 'Property not found' });
      return;
    }

    if (!isPropertyOwnerOrAdmin(existing.owner, req.user)) {
      res.status(403).json({ message: 'Forbidden: you do not own this property' });
      return;
    }

    existing.status = 'archived';
    existing.availability = { ...existing.availability, isAvailable: false };
    await existing.save();

    res.json({ message: 'Property archived', property: existing });
  } catch (error) {
    res.status(500).json({ message: (error as Error).message });
  }
});

router.delete('/:id', protect, authorize('owner', 'admin'), async (req: AuthRequest, res: Response) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      res.status(400).json({ message: 'Invalid property ID' });
      return;
    }

    const existing = await Property.findById(req.params.id);
    if (!existing) {
      res.status(404).json({ message: 'Property not found' });
      return;
    }

    if (!isPropertyOwnerOrAdmin(existing.owner, req.user)) {
      res.status(403).json({ message: 'Forbidden: you do not own this property' });
      return;
    }

    if (req.query.archive === 'true') {
      existing.status = 'archived';
      existing.availability = { ...existing.availability, isAvailable: false };
      await existing.save();
      res.json({ message: 'Property archived', property: existing });
      return;
    }

    const deleted = await Property.findByIdAndDelete(req.params.id);
    if (!deleted) {
      res.status(409).json({ message: 'Reported listings can only be archived.' });
      return;
    }
    res.json({ message: 'Property deleted' });
  } catch (error) {
    res.status(500).json({ message: (error as Error).message });
  }
});

export default router;
