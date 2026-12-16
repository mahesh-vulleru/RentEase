import { Router, Response } from 'express';
import { authorize, AuthRequest, protect } from '../middleware/auth.js';
import { Property } from '../models/Property.js';

const router = Router();

router.get('/', async (req, res: Response) => {
  try {
    const { city, type, status, minPrice, maxPrice } = req.query;
    const filter: Record<string, unknown> = {};

    if (city) filter['address.city'] = new RegExp(String(city), 'i');
    if (type) filter.type = String(type);
    if (status) filter.status = String(status);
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
    const property = await Property.findById(req.params.id)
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
      ...req.body,
      owner: req.body.owner || req.user?.id,
    });
    res.status(201).json({ property });
  } catch (error) {
    res.status(400).json({ message: (error as Error).message });
  }
});

router.put('/:id', protect, authorize('owner', 'agent', 'admin'), async (req: AuthRequest, res: Response) => {
  try {
    const property = await Property.findByIdAndUpdate(req.params.id, req.body, {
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
