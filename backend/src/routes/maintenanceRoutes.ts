import { Router, Response } from 'express';
import { AuthRequest, protect } from '../middleware/auth.js';
import { MaintenanceRequest } from '../models/MaintenanceRequest.js';

const router = Router();

router.get('/', protect, async (req: AuthRequest, res: Response) => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.user?.role === 'tenant') filter.tenant = req.user.id;
    if (req.user?.role === 'agent') filter.assignedAgent = req.user.id;

    const requests = await MaintenanceRequest.find(filter)
      .populate('property', 'title address')
      .populate('tenant', 'name email')
      .sort({ createdAt: -1 });

    res.json({ requests });
  } catch (error) {
    res.status(500).json({ message: (error as Error).message });
  }
});

router.post('/', protect, async (req: AuthRequest, res: Response) => {
  try {
    const request = await MaintenanceRequest.create({
      ...req.body,
      tenant: req.user?.id,
    });
    res.status(201).json({ request });
  } catch (error) {
    res.status(400).json({ message: (error as Error).message });
  }
});

router.patch('/:id', protect, async (req: AuthRequest, res: Response) => {
  try {
    const request = await MaintenanceRequest.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!request) {
      res.status(404).json({ message: 'Maintenance request not found' });
      return;
    }
    res.json({ request });
  } catch (error) {
    res.status(400).json({ message: (error as Error).message });
  }
});

export default router;
