import { NextFunction, Router, Response } from 'express';
import { authorize, AuthRequest, protect } from '../middleware/auth.js';
import { Lease } from '../models/Lease.js';
import { isPositiveNumber, isValidObjectId } from '../utils/validation.js';

const router = Router();

router.get('/', protect, async (req: AuthRequest, res: Response, next: NextFunction) => {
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
    next(error);
  }
});

router.post('/', protect, authorize('owner', 'agent', 'admin'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { property, tenant, owner, agent, startDate, endDate, monthlyRent, securityDeposit, terms } = req.body ?? {};

    if (!isValidObjectId(property) || !isValidObjectId(tenant)) {
      res.status(400).json({ message: 'Valid property and tenant IDs are required' });
      return;
    }

    const parsedStart = new Date(startDate);
    const parsedEnd = new Date(endDate);
    if (Number.isNaN(parsedStart.getTime()) || Number.isNaN(parsedEnd.getTime()) || parsedEnd <= parsedStart) {
      res.status(400).json({ message: 'Valid startDate and endDate (after startDate) are required' });
      return;
    }

    if (!isPositiveNumber(Number(monthlyRent))) {
      res.status(400).json({ message: 'monthlyRent must be a positive number' });
      return;
    }

    const ownerId = owner && isValidObjectId(owner) ? owner : req.user?.id;
    const lease = await Lease.create({
      property,
      tenant,
      owner: ownerId,
      ...(agent && isValidObjectId(agent) ? { agent } : {}),
      startDate: parsedStart,
      endDate: parsedEnd,
      monthlyRent: Number(monthlyRent),
      ...(securityDeposit !== undefined ? { securityDeposit: Number(securityDeposit) } : {}),
      ...(typeof terms === 'string' ? { terms: terms.trim() } : {}),
    });
    res.status(201).json({ lease });
  } catch (error) {
    next(error);
  }
});

export default router;
