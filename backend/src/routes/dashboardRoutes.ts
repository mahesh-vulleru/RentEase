import { Router, Response } from 'express';
import { AuthRequest, protect } from '../middleware/auth.js';
import { Lease } from '../models/Lease.js';
import { MaintenanceRequest } from '../models/MaintenanceRequest.js';
import { Payment } from '../models/Payment.js';
import { Property } from '../models/Property.js';
import { User } from '../models/User.js';

const router = Router();

router.get('/stats', protect, async (req: AuthRequest, res: Response) => {
  try {
    const role = req.user?.role;
    const [propertiesCount, activeLeases, pendingPayments, openMaintenance, usersCount] =
      await Promise.all([
        Property.countDocuments(role === 'owner' ? { owner: req.user?.id } : {}),
        Lease.countDocuments({ status: 'active' }),
        Payment.countDocuments({ status: 'pending' }),
        MaintenanceRequest.countDocuments({ status: { $in: ['open', 'in_progress'] } }),
        role === 'admin' ? User.countDocuments() : Promise.resolve(0),
      ]);

    res.json({
      role,
      stats: {
        propertiesCount,
        activeLeases,
        pendingPayments,
        openMaintenance,
        ...(role === 'admin' ? { usersCount } : {}),
      },
    });
  } catch (error) {
    res.status(500).json({ message: (error as Error).message });
  }
});

export default router;
