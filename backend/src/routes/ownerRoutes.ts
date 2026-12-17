import { Router, Response } from 'express';
import { authorize, AuthRequest, protect } from '../middleware/auth.js';
import { Property } from '../models/Property.js';
import { Payment } from '../models/Payment.js';
import { Lease } from '../models/Lease.js';
import { Agreement } from '../models/Agreement.js';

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

router.get('/dashboard/occupancy', protect, authorize('owner'), async (req: AuthRequest, res: Response) => {
  try {
    const ownerId = req.user!.id;
    const properties = await Property.find({ owner: ownerId }).select('_id status').lean();
    const totalProperties = properties.length;

    if (totalProperties === 0) {
      res.json({
        totalProperties: 0,
        occupiedProperties: 0,
        vacantProperties: 0,
        occupancyPercentage: 0,
      });
      return;
    }

    const propIds = properties.map((p) => p._id);
    const [activeAgreements, activeLeases] = await Promise.all([
      Agreement.find({ property: { $in: propIds }, status: 'Active' }).select('property').lean(),
      Lease.find({ owner: ownerId, property: { $in: propIds }, status: 'active' }).select('property').lean(),
    ]);

    const occupiedSet = new Set<string>();
    for (const prop of properties) {
      if (prop.status === 'rented') occupiedSet.add(String(prop._id));
    }
    for (const ag of activeAgreements) {
      if (ag.property) occupiedSet.add(String(ag.property));
    }
    for (const lease of activeLeases) {
      if (lease.property) occupiedSet.add(String(lease.property));
    }

    const occupiedProperties = occupiedSet.size;
    const vacantProperties = Math.max(0, totalProperties - occupiedProperties);
    const occupancyPercentage = Math.round((occupiedProperties / totalProperties) * 100);

    res.json({
      totalProperties,
      occupiedProperties,
      vacantProperties,
      occupancyPercentage,
    });
  } catch (error) {
    res.status(500).json({ message: (error as Error).message });
  }
});

export default router;
