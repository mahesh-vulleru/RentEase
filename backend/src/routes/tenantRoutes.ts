import { Router, Response } from 'express';
import { Types } from 'mongoose';
import { AuthRequest, authorize, protect } from '../middleware/auth.js';
import { Application } from '../models/Application.js';
import { Lease } from '../models/Lease.js';
import { MaintenanceRequest } from '../models/MaintenanceRequest.js';
import { Payment } from '../models/Payment.js';
import { Property } from '../models/Property.js';
import { SavedProperty } from '../models/SavedProperty.js';

const router = Router();

router.get('/dashboard', protect, authorize('tenant', 'admin'), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.id;

    const [leases, payments, maintenanceRequests, applications, savedPropertiesCount] =
      await Promise.all([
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
        SavedProperty.countDocuments({ tenant: tenantId }),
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
        savedPropertiesCount,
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

router.get(
  '/saved-properties',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.id;
      const records = await SavedProperty.find({ tenant: tenantId })
        .populate('property')
        .sort({ createdAt: -1 })
        .lean();

      const savedProperties = records
        .filter((record) => Boolean(record.property))
        .map((record) => ({
          _id: record._id,
          savedAt: record.createdAt,
          property: record.property,
        }));

      res.json({ savedProperties });
    } catch {
      res.status(500).json({ message: 'Unable to load saved properties' });
    }
  }
);

router.post(
  '/saved-properties',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.id;
      const propertyId = typeof req.body?.propertyId === 'string' ? req.body.propertyId.trim() : '';

      if (!Types.ObjectId.isValid(propertyId)) {
        res.status(400).json({ message: 'Invalid property identifier' });
        return;
      }

      const property = await Property.findById(propertyId).lean();
      if (!property) {
        res.status(404).json({ message: 'Property not found' });
        return;
      }

      const existing = await SavedProperty.findOne({ tenant: tenantId, property: propertyId }).lean();
      if (existing) {
        res.status(409).json({ message: 'Property is already saved to your favourites' });
        return;
      }

      const created = await SavedProperty.create({ tenant: tenantId, property: propertyId });
      res.status(201).json({
        message: 'Property saved to favourites',
        savedProperty: {
          _id: created.id,
          property,
          savedAt: created.createdAt,
        },
      });
    } catch (error) {
      if ((error as { code?: number }).code === 11000) {
        res.status(409).json({ message: 'Property is already saved to your favourites' });
        return;
      }
      res.status(500).json({ message: 'Unable to save property' });
    }
  }
);

router.delete(
  '/saved-properties/:propertyId',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.id;
      const propertyId = String(req.params.propertyId ?? '').trim();

      if (!Types.ObjectId.isValid(propertyId)) {
        res.status(400).json({ message: 'Invalid property identifier' });
        return;
      }

      const removed = await SavedProperty.findOneAndDelete({
        tenant: tenantId,
        property: propertyId,
      });

      if (!removed) {
        res.status(404).json({ message: 'Saved property not found' });
        return;
      }

      res.json({ message: 'Property removed from favourites', propertyId });
    } catch {
      res.status(500).json({ message: 'Unable to remove saved property' });
    }
  }
);

export default router;
