import { Router, Response } from 'express';
import { authorize, AuthRequest, protect } from '../middleware/auth.js';
import { Property } from '../models/Property.js';
import { Payment } from '../models/Payment.js';
import { Lease } from '../models/Lease.js';

const router = Router();

router.get('/dashboard', protect, authorize('owner'), async (req: AuthRequest, res: Response) => {
  try {
    const ownerId = req.user!.id;

    const [
      totalProperties,
      occupiedProperties,
      vacantProperties,
      paidPayments,
      pendingRentPayments,
      recentProperties,
      recentLeases,
    ] = await Promise.all([
      Property.countDocuments({ owner: ownerId }),
      Property.countDocuments({ owner: ownerId, status: 'rented' }),
      Property.countDocuments({ owner: ownerId, status: 'available' }),
      Payment.find({ owner: ownerId, status: 'paid' }).select('amount paidDate updatedAt').lean(),
      Payment.countDocuments({ owner: ownerId, status: { $in: ['pending', 'overdue'] } }),
      Property.find({ owner: ownerId })
        .select('title address price type status createdAt updatedAt')
        .sort({ updatedAt: -1 })
        .limit(5)
        .lean(),
      Lease.find({ owner: ownerId })
        .populate('property', 'title')
        .populate('tenant', 'name')
        .sort({ updatedAt: -1 })
        .limit(5)
        .lean(),
    ]);

    const totalRentalIncome = paidPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const occupancyPercentage =
      totalProperties > 0 ? Math.round((occupiedProperties / totalProperties) * 100) : 0;

    const recentActivity = recentLeases.map((lease) => ({
      id: `lease-${lease._id}`,
      title: `Lease ${lease.status} — ${(lease.property as { title?: string } | null)?.title || 'Property'}`,
      actor: (lease.tenant as { name?: string } | null)?.name || 'Tenant',
      timestamp: lease.updatedAt,
      status: lease.status,
    }));

    res.json({
      owner: {
        id: req.user!.id,
        name: req.user!.name,
        email: req.user!.email,
      },
      summary: {
        totalProperties,
        occupiedProperties,
        vacantProperties,
        occupancyPercentage,
        totalRentalIncome,
        pendingRentPayments,
      },
      recentProperties,
      recentActivity,
    });
  } catch (error) {
    res.status(500).json({ message: (error as Error).message });
  }
});

export default router;
