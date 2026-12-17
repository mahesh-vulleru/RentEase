import { Router, Response } from 'express';
import { AuthRequest, authorize, protect } from '../middleware/auth.js';
import { Application } from '../models/Application.js';
import { Lease } from '../models/Lease.js';
import { MaintenanceRequest } from '../models/MaintenanceRequest.js';
import { Payment } from '../models/Payment.js';
import { User } from '../models/User.js';

const router = Router();

router.get('/dashboard', protect, authorize('tenant', 'admin'), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.id;

    const [leases, payments, maintenanceRequests, applications, userDoc] = await Promise.all([
      Lease.find({ tenant: tenantId }).populate('property', 'title address price').sort({ startDate: -1 }).lean(),
      Payment.find({ tenant: tenantId }).sort({ dueDate: -1 }).limit(6).lean(),
      MaintenanceRequest.find({ tenant: tenantId })
        .populate('property', 'title')
        .sort({ createdAt: -1 })
        .limit(6)
        .lean(),
      Application.find({ applicant: tenantId })
        .populate('property', 'title address price')
        .sort({ createdAt: -1 })
        .limit(6)
        .lean(),
      User.findById(tenantId).select('savedProperties').lean(),
    ]);

    const activeLeases = leases.filter((lease) => lease.status === 'active');
    const primaryLease = activeLeases[0] ?? null;

    const unpaidPayments = payments
      .filter((p) => p.status === 'pending' || p.status === 'overdue')
      .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
    const nextPayment = unpaidPayments[0] ?? null;

    const openRequests = maintenanceRequests.filter(
      (item) => item.status === 'open' || item.status === 'in_progress'
    );

    const savedList = (userDoc as { savedProperties?: unknown[] } | null)?.savedProperties;

    res.json({
      overview: {
        activeLeasesCount: activeLeases.length,
        activePropertyTitle:
          (primaryLease?.property as { title?: string } | undefined)?.title ?? null,
        nextRentDueAmount: nextPayment?.amount ?? primaryLease?.monthlyRent ?? 0,
        nextRentDueDate: nextPayment?.dueDate ?? null,
        openMaintenanceCount: openRequests.length,
        latestMaintenanceTitle: openRequests[0]?.title ?? null,
        activeLeaseEndDate: primaryLease?.endDate ?? null,
        applicationsCount: applications.length,
        savedPropertiesCount: Array.isArray(savedList) ? savedList.length : 0,
      },
      activeLease: primaryLease,
      recentPayments: payments,
      maintenanceRequests,
      recentApplications: applications,
    });
  } catch {
    res.status(500).json({ message: 'Unable to load tenant dashboard data' });
  }
});

export default router;
