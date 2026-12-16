import { Router, Response } from 'express';
import { authorize, AuthRequest, protect } from '../middleware/auth.js';
import { Lease } from '../models/Lease.js';

const router = Router();

router.get('/', protect, async (req: AuthRequest, res: Response) => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.user?.role === 'tenant') filter.tenant = req.user.id;
    if (req.user?.role === 'owner') filter.owner = req.user.id;
    if (req.user?.role === 'agent') filter.agent = req.user.id;

    const leases = await Lease.find(filter)
      .populate('property', 'title address price')
      .populate('tenant', 'name email')
      .populate('owner', 'name email')
      .sort({ createdAt: -1 });

    res.json({ leases });
  } catch (error) {
    res.status(500).json({ message: (error as Error).message });
  }
});

router.post('/', protect, authorize('owner', 'agent', 'admin'), async (req: AuthRequest, res: Response) => {
  try {
    const lease = await Lease.create({
      ...req.body,
      owner: req.body.owner || req.user?.id,
    });
    res.status(201).json({ lease });
  } catch (error) {
    res.status(400).json({ message: (error as Error).message });
  }
});

export default router;
