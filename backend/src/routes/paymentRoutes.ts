import { Router, Response } from 'express';
import { AuthRequest, protect } from '../middleware/auth.js';
import { Payment } from '../models/Payment.js';

const router = Router();

router.get('/', protect, async (req: AuthRequest, res: Response) => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.user?.role === 'tenant') filter.tenant = req.user.id;
    if (req.user?.role === 'owner') filter.owner = req.user.id;

    const payments = await Payment.find(filter)
      .populate('lease', 'monthlyRent startDate endDate')
      .populate('tenant', 'name email')
      .sort({ dueDate: -1 });

    res.json({ payments });
  } catch (error) {
    res.status(500).json({ message: (error as Error).message });
  }
});

router.post('/', protect, async (req: AuthRequest, res: Response) => {
  try {
    const payment = await Payment.create({
      ...req.body,
      tenant: req.body.tenant || req.user?.id,
    });
    res.status(201).json({ payment });
  } catch (error) {
    res.status(400).json({ message: (error as Error).message });
  }
});

export default router;
