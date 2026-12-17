import { NextFunction, Router, Response } from 'express';
import { AuthRequest, protect } from '../middleware/auth.js';
import { Payment } from '../models/Payment.js';
import { isPositiveNumber, isValidObjectId } from '../utils/validation.js';

const router = Router();

router.get('/', protect, async (req: AuthRequest, res: Response, next: NextFunction) => {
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
    next(error);
  }
});

router.post('/', protect, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { lease, owner, tenant, amount, dueDate, method, reference } = req.body ?? {};

    if (!isValidObjectId(lease) || !isValidObjectId(owner)) {
      res.status(400).json({ message: 'Valid lease and owner IDs are required' });
      return;
    }

    if (!isPositiveNumber(Number(amount))) {
      res.status(400).json({ message: 'amount must be a positive number' });
      return;
    }

    const parsedDueDate = new Date(dueDate);
    if (Number.isNaN(parsedDueDate.getTime())) {
      res.status(400).json({ message: 'Valid dueDate is required' });
      return;
    }

    const tenantId = tenant && isValidObjectId(tenant) ? tenant : req.user?.id;
    const payment = await Payment.create({
      lease,
      owner,
      tenant: tenantId,
      amount: Number(amount),
      dueDate: parsedDueDate,
      ...(typeof method === 'string' ? { method: method.trim() } : {}),
      ...(typeof reference === 'string' ? { reference: reference.trim() } : {}),
    });
    res.status(201).json({ payment });
  } catch (error) {
    next(error);
  }
});

export default router;
