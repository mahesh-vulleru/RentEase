import { Router, Response } from 'express';
import { authorize, AuthRequest, protect } from '../middleware/auth.js';
import { Property } from '../models/Property.js';

const router = Router();

// Ordinary listing writes cannot set review metadata or use MongoDB update operators.
function listingFields(body: Record<string, unknown>) {
  if (body.status !== undefined && (typeof body.status !== 'string' || body.status === 'rejected')) {
    throw new Error('Invalid listing status. Rejection requires an admin review.');
  }
  const allowed = ['title', 'description', 'address', 'price', 'type', 'bedrooms', 'bathrooms',
    'areaSqFt', 'status', 'amenities', 'images', 'owner', 'agent', 'featured'];
  return Object.fromEntries(Object.entries(body).filter(([key]) => allowed.includes(key)));
}

const publicStatus = { $nin: ['pending_approval', 'rejected'] };

router.get('/', async (req, res: Response) => {
  try {
    const { city, type, status, minPrice, maxPrice } = req.query;
    const filter: Record<string, unknown> = { status: publicStatus };

    if (city) filter['address.city'] = new RegExp(String(city), 'i');
    if (type) filter.type = String(type);
    if (status) filter.status = { ...publicStatus, $eq: String(status) };
    if (minPrice || maxPrice) {
      filter.price = {
        ...(minPrice ? { $gte: Number(minPrice) } : {}),
        ...(maxPrice ? { $lte: Number(maxPrice) } : {}),
      };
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
    const property = await Property.findOne({ _id: req.params.id, status: publicStatus })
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
    const property = await Property.create({
      ...listingFields(req.body),
      status: req.user?.role === 'admin' ? (req.body.status ?? 'available') : 'pending_approval',
      owner: req.body.owner || req.user?.id,
    });
    res.status(201).json({ property });
  } catch (error) {
    res.status(400).json({ message: (error as Error).message });
  }
});

router.put('/:id', protect, authorize('owner', 'agent', 'admin'), async (req: AuthRequest, res: Response) => {
  try {
    const changes = listingFields(req.body);
    const property = await Property.findOneAndUpdate({
      _id: req.params.id,
      ...(changes.status === 'pending_approval' ? { decision: { $exists: false } }
        : changes.status !== undefined ? { status: publicStatus } : {}),
    }, { $set: changes }, {
      new: true,
      runValidators: true,
    });
    if (!property) {
      res.status(404).json({ message: 'Property not found' });
      return;
    }
    res.json({ property });
  } catch (error) {
    res.status(400).json({ message: (error as Error).message });
  }
});

router.delete('/:id', protect, authorize('owner', 'admin'), async (req: AuthRequest, res: Response) => {
  try {
    const property = await Property.findByIdAndDelete(req.params.id);
    if (!property) {
      res.status(404).json({ message: 'Property not found' });
      return;
    }
    res.json({ message: 'Property deleted' });
  } catch (error) {
    res.status(500).json({ message: (error as Error).message });
  }
});

export default router;
