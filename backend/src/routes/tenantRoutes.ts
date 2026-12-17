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

router.get(
  '/applications',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const applications = await Application.find({ applicant: req.user!.id })
        .populate('property', 'title address price status')
        .populate('owner', 'name email')
        .sort({ createdAt: -1 })
        .lean();

      res.json({ applications });
    } catch {
      res.status(500).json({ message: 'Unable to load rental applications' });
    }
  }
);

router.post(
  '/applications',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.id;
      const body = (req.body ?? {}) as {
        propertyId?: unknown;
        moveInDate?: unknown;
        monthlyIncome?: unknown;
        occupants?: unknown;
        employmentStatus?: unknown;
        notes?: unknown;
      };

      const propertyId = typeof body.propertyId === 'string' ? body.propertyId.trim() : '';
      if (!Types.ObjectId.isValid(propertyId)) {
        res.status(400).json({ message: 'Please select a valid property' });
        return;
      }

      const rawMoveIn = typeof body.moveInDate === 'string' ? body.moveInDate.trim() : '';
      const moveInDate = new Date(rawMoveIn);
      if (!rawMoveIn || Number.isNaN(moveInDate.getTime())) {
        res.status(400).json({ message: 'Please enter a valid move-in date' });
        return;
      }

      const todayStart = new Date();
      todayStart.setUTCHours(0, 0, 0, 0);
      if (moveInDate.getTime() < todayStart.getTime()) {
        res.status(400).json({ message: 'Move-in date cannot be in the past' });
        return;
      }

      const monthlyIncome = Number(body.monthlyIncome);
      if (!Number.isFinite(monthlyIncome) || monthlyIncome <= 0) {
        res.status(400).json({ message: 'Monthly income must be a positive number' });
        return;
      }

      const occupants = body.occupants !== undefined ? Number(body.occupants) : 1;
      if (!Number.isInteger(occupants) || occupants < 1 || occupants > 20) {
        res.status(400).json({ message: 'Occupants must be a whole number between 1 and 20' });
        return;
      }

      const employmentStatus =
        typeof body.employmentStatus === 'string' ? body.employmentStatus.trim() : '';
      if (employmentStatus.length > 100) {
        res.status(400).json({ message: 'Employment status must be 100 characters or fewer' });
        return;
      }

      const notes = typeof body.notes === 'string' ? body.notes.trim() : '';
      if (notes.length > 1000) {
        res.status(400).json({ message: 'Application notes must be 1000 characters or fewer' });
        return;
      }

      const property = await Property.findById(propertyId).lean();
      if (!property) {
        res.status(404).json({ message: 'Property not found' });
        return;
      }

      if (property.status !== 'available') {
        res.status(400).json({ message: 'This property is not currently available for applications' });
        return;
      }

      const activeDuplicate = await Application.findOne({
        property: propertyId,
        applicant: tenantId,
        status: { $in: ['submitted', 'under_review'] },
      }).lean();

      if (activeDuplicate) {
        res.status(409).json({ message: 'You already have an active application for this property' });
        return;
      }

      const created = await Application.create({
        property: propertyId,
        applicant: tenantId,
        owner: property.owner,
        moveInDate,
        monthlyIncome,
        occupants,
        ...(employmentStatus ? { employmentStatus } : {}),
        ...(notes ? { notes } : {}),
        status: 'submitted',
      });

      res.status(201).json({
        message: 'Rental application submitted successfully',
        application: created,
      });
    } catch {
      res.status(500).json({ message: 'Unable to submit rental application' });
    }
  }
);

router.get(
  '/applications/:id',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      if (!Types.ObjectId.isValid(id)) {
        res.status(400).json({ message: 'Invalid application identifier' });
        return;
      }

      const application = await Application.findById(id)
        .populate('property', 'title address price status')
        .populate('owner', 'name email')
        .lean();

      if (!application) {
        res.status(404).json({ message: 'Application not found' });
        return;
      }

      if (req.user!.role !== 'admin' && String(application.applicant) !== req.user!.id) {
        res.status(403).json({ message: 'Forbidden: cannot access another tenant application' });
        return;
      }

      res.json({ application });
    } catch {
      res.status(500).json({ message: 'Unable to load application' });
    }
  }
);

router.patch(
  '/applications/:id/withdraw',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      if (!Types.ObjectId.isValid(id)) {
        res.status(400).json({ message: 'Invalid application identifier' });
        return;
      }

      const application = await Application.findById(id);
      if (!application) {
        res.status(404).json({ message: 'Application not found' });
        return;
      }

      if (req.user!.role !== 'admin' && String(application.applicant) !== req.user!.id) {
        res.status(403).json({ message: 'Forbidden: cannot modify another tenant application' });
        return;
      }

      if (application.status !== 'submitted' && application.status !== 'under_review') {
        res.status(400).json({ message: 'Only pending applications can be withdrawn' });
        return;
      }

      application.status = 'withdrawn';
      application.withdrawnAt = new Date();
      await application.save();

      res.json({
        message: 'Application withdrawn',
        application,
      });
    } catch {
      res.status(500).json({ message: 'Unable to withdraw application' });
    }
  }
);

export default router;
