import crypto from 'node:crypto';
import { Router, Response } from 'express';
import { Types } from 'mongoose';
import { AuthRequest, authorize, protect } from '../middleware/auth.js';
import { Application } from '../models/Application.js';
import { Lease } from '../models/Lease.js';
import { Lead } from '../models/Lead.js';
import { MaintenanceRequest } from '../models/MaintenanceRequest.js';
import { Payment } from '../models/Payment.js';
import { Property } from '../models/Property.js';
import { PropertyReview } from '../models/PropertyReview.js';
import { SavedProperty } from '../models/SavedProperty.js';
import { TenantDocument } from '../models/TenantDocument.js';
import { TenantMessage } from '../models/TenantMessage.js';
import { User } from '../models/User.js';
import { Visit } from '../models/Visit.js';

const router = Router();
const MAINTENANCE_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
const MAINTENANCE_STATUSES = ['open', 'in_progress', 'resolved', 'closed'] as const;
const PAYMENT_METHODS = ['card', 'bank_transfer', 'ach', 'cash'] as const;
const ACTIVITY_CATEGORIES = ['payment', 'application', 'maintenance', 'visit'] as const;
const RENEWAL_ACTIONS = ['renew', 'move_out'] as const;
const ALLOWED_RENEWAL_TERMS = [6, 12, 24] as const;
const DOC_CATEGORIES = ['id_proof', 'income_proof', 'reference', 'lease', 'other'] as const;
const MESSAGE_CATEGORIES = ['lease', 'payment', 'maintenance', 'general'] as const;

router.get('/dashboard', protect, authorize('tenant', 'admin'), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.id;
    const tenantEmail = req.user!.email.toLowerCase();

    const [leases, payments, maintenanceRequests, applications, savedPropertiesCount, savedPreview, upcomingVisits] =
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
        SavedProperty.find({ tenant: tenantId })
          .populate({ path: 'property', select: 'title address price status', match: { reportHold: null } })
          .sort({ createdAt: -1 })
          .limit(3)
          .lean(),
        Visit.find({ tenantEmail, status: { $in: ['Pending', 'Confirmed'] } })
          .populate('property', 'title address')
          .sort({ visitDate: 1 })
          .limit(4)
          .lean(),
      ]);

    const activeLeases = leases.filter((lease) => lease.status === 'active');
    const primaryLease = activeLeases[0] ?? null;

    const unpaidPayments = payments
      .filter((p) => p.status === 'pending' || p.status === 'overdue')
      .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
    const nextPayment = unpaidPayments[0] ?? null;
    const totalPaidAmount = payments
      .filter((p) => p.status === 'paid')
      .reduce((sum, p) => sum + (p.amount || 0), 0);
    const pendingPaymentsCount = payments.filter((p) => p.status === 'pending').length;
    const overduePaymentsCount = payments.filter((p) => p.status === 'overdue').length;

    const openRequests = maintenanceRequests.filter(
      (item) => item.status === 'open' || item.status === 'in_progress'
    );

    res.json({
      overview: {
        activeLeasesCount: activeLeases.length,
        activePropertyId:
          (primaryLease?.property as { _id?: unknown } | undefined)?._id
            ? String((primaryLease?.property as { _id?: unknown })._id)
            : null,
        activePropertyTitle:
          (primaryLease?.property as { title?: string } | undefined)?.title ?? null,
        nextRentDueAmount: nextPayment?.amount ?? primaryLease?.monthlyRent ?? 0,
        nextRentDueDate: nextPayment?.dueDate ?? null,
        totalPaidAmount,
        pendingPaymentsCount,
        overduePaymentsCount,
        openMaintenanceCount: openRequests.length,
        latestMaintenanceTitle: openRequests[0]?.title ?? null,
        activeLeaseEndDate: primaryLease?.endDate ?? null,
        applicationsCount: applications.length,
        savedPropertiesCount,
        upcomingVisitsCount: upcomingVisits.length,
      },
      activeLease: primaryLease,
      recentPayments: payments,
      maintenanceRequests,
      recentApplications: applications,
      savedPreview: savedPreview.filter((item) => Boolean(item.property)),
      upcomingVisits,
    });
  } catch {
    res.status(500).json({ message: 'Unable to load tenant dashboard data' });
  }
});

function isValidMaintenancePhoto(value: string): boolean {
  if (value.startsWith('/uploads/') || /^https?:\/\/.+/i.test(value)) {
    return value.length <= 500;
  }
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(value)) {
    return value.length <= 700_000;
  }
  return false;
}

router.post(
  '/maintenance',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.id;
      const body = (req.body ?? {}) as {
        propertyId?: unknown;
        title?: unknown;
        description?: unknown;
        priority?: unknown;
        photos?: unknown;
      };

      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const description = typeof body.description === 'string' ? body.description.trim() : '';
      const rawPriority = typeof body.priority === 'string' ? body.priority.trim().toLowerCase() : 'medium';

      if (title.length < 3 || title.length > 120) {
        res.status(400).json({ message: 'Title must be between 3 and 120 characters' });
        return;
      }

      if (description.length < 5 || description.length > 1000) {
        res.status(400).json({ message: 'Description must be between 5 and 1000 characters' });
        return;
      }

      if (!MAINTENANCE_PRIORITIES.includes(rawPriority as (typeof MAINTENANCE_PRIORITIES)[number])) {
        res.status(400).json({ message: 'Invalid maintenance priority' });
        return;
      }

      const rawPhotos = Array.isArray(body.photos) ? body.photos : [];
      if (rawPhotos.length > 5) {
        res.status(400).json({ message: 'Up to 5 maintenance photos are allowed' });
        return;
      }
      const photos: string[] = [];
      for (const item of rawPhotos) {
        if (typeof item !== 'string' || !isValidMaintenancePhoto(item.trim())) {
          res.status(400).json({ message: 'Invalid maintenance photo format' });
          return;
        }
        photos.push(item.trim());
      }

      let propertyId = typeof body.propertyId === 'string' ? body.propertyId.trim() : '';
      if (!propertyId) {
        const activeLease = await Lease.findOne({ tenant: tenantId, status: 'active' }).lean();
        if (activeLease?.property) {
          propertyId = String(activeLease.property);
        }
      }

      if (!Types.ObjectId.isValid(propertyId)) {
        res.status(400).json({ message: 'A valid property is required for maintenance requests' });
        return;
      }

      const created = await MaintenanceRequest.create({
        property: propertyId,
        tenant: tenantId,
        title,
        description,
        priority: rawPriority,
        photos,
        status: 'open',
      });

      res.status(201).json({
        message: 'Maintenance request submitted',
        maintenanceRequest: created,
      });
    } catch {
      res.status(500).json({ message: 'Unable to submit maintenance request' });
    }
  }
);

router.get(
  '/saved-properties',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.id;
      const records = await SavedProperty.find({ tenant: tenantId })
        .populate({ path: 'property', match: { reportHold: null } })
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
      if (!property || property.status === 'archived') {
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

router.get(
  '/payments',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.id;
      const [leases, payments] = await Promise.all([
        Lease.find({ tenant: tenantId })
          .populate('property', 'title address price')
          .populate('owner', 'name email')
          .sort({ startDate: -1 })
          .lean(),
        Payment.find({ tenant: tenantId })
          .populate('lease', 'monthlyRent startDate endDate status')
          .sort({ dueDate: -1 })
          .lean(),
      ]);

      const totalPaid = payments
        .filter((p) => p.status === 'paid')
        .reduce((sum, p) => sum + (p.amount || 0), 0);
      const totalPending = payments
        .filter((p) => p.status === 'pending')
        .reduce((sum, p) => sum + (p.amount || 0), 0);
      const totalOverdue = payments
        .filter((p) => p.status === 'overdue')
        .reduce((sum, p) => sum + (p.amount || 0), 0);

      const totalDepositHeld = leases
        .filter((l) => (l.depositStatus ?? 'held') !== 'refunded')
        .reduce((sum, l) => sum + (l.securityDeposit || 0), 0);
      const totalDepositRefunded = leases
        .filter((l) => l.depositStatus === 'refunded')
        .reduce((sum, l) => sum + (l.securityDeposit || 0), 0);

      res.json({
        leases,
        payments,
        summary: {
          totalPaid,
          totalPending,
          totalOverdue,
          totalDepositHeld,
          totalDepositRefunded,
        },
      });
    } catch {
      res.status(500).json({ message: 'Unable to load lease and payment records' });
    }
  }
);

router.post(
  '/payments/:id/pay',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const paymentId = String(req.params.id ?? '').trim();
      if (!Types.ObjectId.isValid(paymentId)) {
        res.status(400).json({ message: 'Invalid payment identifier' });
        return;
      }

      const method = typeof req.body?.method === 'string' ? req.body.method.trim().toLowerCase() : 'card';
      if (!PAYMENT_METHODS.includes(method as (typeof PAYMENT_METHODS)[number])) {
        res.status(400).json({ message: 'Payment method must be card, bank_transfer, ach, or cash' });
        return;
      }

      const payment = await Payment.findById(paymentId);
      if (!payment) {
        res.status(404).json({ message: 'Payment record not found' });
        return;
      }

      if (req.user!.role !== 'admin' && String(payment.tenant) !== req.user!.id) {
        res.status(403).json({ message: 'Forbidden: cannot pay another tenant invoice' });
        return;
      }

      if (payment.status !== 'pending' && payment.status !== 'overdue') {
        res.status(400).json({ message: 'Only pending or overdue invoices can be paid' });
        return;
      }

      payment.status = 'paid';
      payment.paidDate = new Date();
      payment.method = method as (typeof PAYMENT_METHODS)[number];
      payment.transactionRef = `TXN-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      await payment.save();

      res.json({
        message: 'Rent payment recorded successfully',
        payment,
      });
    } catch {
      res.status(500).json({ message: 'Unable to process rent payment' });
    }
  }
);

router.post(
  '/visits',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        propertyId?: unknown;
        visitDate?: unknown;
        timeSlot?: unknown;
        notes?: unknown;
      };

      const propertyId = typeof body.propertyId === 'string' ? body.propertyId.trim() : '';
      if (!Types.ObjectId.isValid(propertyId)) {
        res.status(400).json({ message: 'Please select a valid property' });
        return;
      }

      const rawDate = typeof body.visitDate === 'string' ? body.visitDate.trim() : '';
      const visitDate = new Date(rawDate);
      if (!rawDate || Number.isNaN(visitDate.getTime())) {
        res.status(400).json({ message: 'Please choose a valid visit date' });
        return;
      }

      const todayStart = new Date();
      todayStart.setUTCHours(0, 0, 0, 0);
      if (visitDate.getTime() < todayStart.getTime()) {
        res.status(400).json({ message: 'Visit date cannot be in the past' });
        return;
      }

      const timeSlot = typeof body.timeSlot === 'string' ? body.timeSlot.trim() : '';
      if (timeSlot.length < 3 || timeSlot.length > 50) {
        res.status(400).json({ message: 'Please provide a valid time slot' });
        return;
      }

      const notes = typeof body.notes === 'string' ? body.notes.trim() : '';
      if (notes.length > 500) {
        res.status(400).json({ message: 'Notes must be 500 characters or fewer' });
        return;
      }

      const property = await Property.findById(propertyId).lean();
      if (!property || property.status === 'archived') {
        res.status(404).json({ message: 'Property not found' });
        return;
      }

      const assignedCoordinator = property.agent ?? property.owner;
      if (!assignedCoordinator) {
        res.status(400).json({ message: 'Property has no assigned coordinator for visits' });
        return;
      }

      const created = await Visit.create({
        agent: assignedCoordinator,
        property: propertyId,
        tenantName: req.user!.name,
        tenantEmail: req.user!.email.toLowerCase(),
        visitDate,
        timeSlot,
        status: 'Pending',
        ...(notes ? { notes } : {}),
        history: [
          {
            status: 'Pending',
            changedBy: new Types.ObjectId(req.user!.id),
            changedAt: new Date(),
            note: 'Requested by tenant',
          },
        ],
      });

      res.status(201).json({
        message: 'Property visit requested',
        visit: created,
      });
    } catch {
      res.status(500).json({ message: 'Unable to schedule property visit' });
    }
  }
);

router.get(
  '/maintenance',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const filter: Record<string, unknown> = { tenant: req.user!.id };
      const status = typeof req.query.status === 'string' ? req.query.status.trim().toLowerCase() : '';
      if (status) {
        if (!MAINTENANCE_STATUSES.includes(status as (typeof MAINTENANCE_STATUSES)[number])) {
          res.status(400).json({ message: 'Invalid maintenance status filter' });
          return;
        }
        filter.status = status;
      }

      const maintenanceRequests = await MaintenanceRequest.find(filter)
        .populate('property', 'title address')
        .populate('assignedAgent', 'name email')
        .sort({ createdAt: -1 })
        .lean();

      res.json({ maintenanceRequests });
    } catch {
      res.status(500).json({ message: 'Unable to load maintenance requests' });
    }
  }
);

router.patch(
  '/maintenance/:id/close',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      if (!Types.ObjectId.isValid(id)) {
        res.status(400).json({ message: 'Invalid maintenance request identifier' });
        return;
      }

      const request = await MaintenanceRequest.findById(id);
      if (!request) {
        res.status(404).json({ message: 'Maintenance request not found' });
        return;
      }

      if (req.user!.role !== 'admin' && String(request.tenant) !== req.user!.id) {
        res.status(403).json({ message: 'Forbidden: cannot modify another tenant request' });
        return;
      }

      if (request.status === 'closed') {
        res.status(400).json({ message: 'Maintenance request is already closed' });
        return;
      }

      request.status = 'closed';
      request.resolvedAt = request.resolvedAt ?? new Date();
      await request.save();

      res.json({
        message: 'Maintenance request closed',
        maintenanceRequest: request,
      });
    } catch {
      res.status(500).json({ message: 'Unable to close maintenance request' });
    }
  }
);

router.post(
  '/maintenance/:id/photos',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      if (!Types.ObjectId.isValid(id)) {
        res.status(400).json({ message: 'Invalid maintenance request identifier' });
        return;
      }

      const incoming = Array.isArray(req.body?.photos) ? req.body.photos : [];
      if (incoming.length === 0 || incoming.length > 5) {
        res.status(400).json({ message: 'Provide between 1 and 5 photos' });
        return;
      }

      const validPhotos: string[] = [];
      for (const p of incoming) {
        if (typeof p !== 'string' || !isValidMaintenancePhoto(p.trim())) {
          res.status(400).json({ message: 'Invalid maintenance photo format' });
          return;
        }
        validPhotos.push(p.trim());
      }

      const request = await MaintenanceRequest.findById(id);
      if (!request) {
        res.status(404).json({ message: 'Maintenance request not found' });
        return;
      }

      if (req.user!.role !== 'admin' && String(request.tenant) !== req.user!.id) {
        res.status(403).json({ message: 'Forbidden: cannot modify another tenant request' });
        return;
      }

      const existing = request.photos ?? [];
      if (existing.length + validPhotos.length > 5) {
        res.status(400).json({ message: 'Maximum 5 photos allowed per maintenance request' });
        return;
      }

      request.photos = [...existing, ...validPhotos];
      await request.save();

      res.json({ message: 'Photos added to maintenance request', maintenanceRequest: request });
    } catch {
      res.status(500).json({ message: 'Unable to attach maintenance photos' });
    }
  }
);

router.post(
  '/maintenance/:id/comments',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      if (!Types.ObjectId.isValid(id)) {
        res.status(400).json({ message: 'Invalid maintenance request identifier' });
        return;
      }

      const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
      if (message.length < 2 || message.length > 500) {
        res.status(400).json({ message: 'Comment must be 2–500 characters' });
        return;
      }

      const request = await MaintenanceRequest.findById(id);
      if (!request) {
        res.status(404).json({ message: 'Maintenance request not found' });
        return;
      }

      if (req.user!.role !== 'admin' && String(request.tenant) !== req.user!.id) {
        res.status(403).json({ message: 'Forbidden: cannot comment on another tenant request' });
        return;
      }

      request.comments = [
        ...(request.comments ?? []),
        {
          author: new Types.ObjectId(req.user!.id),
          authorName: req.user!.name,
          role: req.user!.role,
          message,
          createdAt: new Date(),
        },
      ];
      await request.save();

      res.status(201).json({ message: 'Comment posted', maintenanceRequest: request });
    } catch {
      res.status(500).json({ message: 'Unable to post maintenance comment' });
    }
  }
);

router.get(
  '/visits',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const visits = await Visit.find({ tenantEmail: req.user!.email.toLowerCase() })
        .populate('property', 'title address')
        .populate('agent', 'name email')
        .sort({ visitDate: 1 })
        .lean();

      res.json({ visits });
    } catch {
      res.status(500).json({ message: 'Unable to load scheduled visits' });
    }
  }
);

router.patch(
  '/visits/:id/cancel',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      if (!Types.ObjectId.isValid(id)) {
        res.status(400).json({ message: 'Invalid visit identifier' });
        return;
      }

      const visit = await Visit.findById(id);
      if (!visit) {
        res.status(404).json({ message: 'Visit not found' });
        return;
      }

      if (
        req.user!.role !== 'admin' &&
        visit.tenantEmail.toLowerCase() !== req.user!.email.toLowerCase()
      ) {
        res.status(403).json({ message: 'Forbidden: cannot cancel another tenant visit' });
        return;
      }

      if (visit.status !== 'Pending' && visit.status !== 'Confirmed') {
        res.status(400).json({ message: 'Only pending or confirmed visits can be cancelled' });
        return;
      }

      visit.status = 'Cancelled';
      visit.history.push({
        status: 'Cancelled',
        changedBy: new Types.ObjectId(req.user!.id),
        changedAt: new Date(),
        note: 'Cancelled by tenant',
      });
      await visit.save();

      res.json({
        message: 'Property visit cancelled',
        visit,
      });
    } catch {
      res.status(500).json({ message: 'Unable to cancel property visit' });
    }
  }
);

router.patch(
  '/visits/:id/reschedule',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      if (!Types.ObjectId.isValid(id)) {
        res.status(400).json({ message: 'Invalid visit identifier' });
        return;
      }

      const rawDate = typeof req.body?.visitDate === 'string' ? req.body.visitDate.trim() : '';
      const visitDate = new Date(rawDate);
      if (!rawDate || Number.isNaN(visitDate.getTime())) {
        res.status(400).json({ message: 'Please choose a valid visit date' });
        return;
      }
      const todayStart = new Date();
      todayStart.setUTCHours(0, 0, 0, 0);
      if (visitDate.getTime() < todayStart.getTime()) {
        res.status(400).json({ message: 'Visit date cannot be in the past' });
        return;
      }

      const timeSlot = typeof req.body?.timeSlot === 'string' ? req.body.timeSlot.trim() : '';
      if (timeSlot.length < 3 || timeSlot.length > 50) {
        res.status(400).json({ message: 'Please provide a valid time slot' });
        return;
      }

      const visit = await Visit.findById(id);
      if (!visit) {
        res.status(404).json({ message: 'Visit not found' });
        return;
      }

      if (
        req.user!.role !== 'admin' &&
        visit.tenantEmail.toLowerCase() !== req.user!.email.toLowerCase()
      ) {
        res.status(403).json({ message: 'Forbidden: cannot reschedule another tenant visit' });
        return;
      }

      if (visit.status !== 'Pending' && visit.status !== 'Confirmed') {
        res.status(400).json({ message: 'Only pending or confirmed visits can be rescheduled' });
        return;
      }

      visit.visitDate = visitDate;
      visit.timeSlot = timeSlot;
      visit.status = 'Pending';
      visit.history.push({
        status: 'Pending',
        changedBy: new Types.ObjectId(req.user!.id),
        changedAt: new Date(),
        note: `Rescheduled by tenant to ${rawDate} ${timeSlot}`,
      });
      await visit.save();

      res.json({ message: 'Property visit rescheduled', visit });
    } catch {
      res.status(500).json({ message: 'Unable to reschedule property visit' });
    }
  }
);

router.post(
  '/visits/:id/feedback',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      if (!Types.ObjectId.isValid(id)) {
        res.status(400).json({ message: 'Invalid visit identifier' });
        return;
      }

      const rating = Number(req.body?.rating);
      const comment = typeof req.body?.comment === 'string' ? req.body.comment.trim() : '';

      if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        res.status(400).json({ message: 'Rating must be a whole number from 1 to 5' });
        return;
      }
      if (comment.length > 400) {
        res.status(400).json({ message: 'Feedback comment must be 400 characters or fewer' });
        return;
      }

      const visit = await Visit.findById(id);
      if (!visit) {
        res.status(404).json({ message: 'Visit not found' });
        return;
      }

      if (
        req.user!.role !== 'admin' &&
        visit.tenantEmail.toLowerCase() !== req.user!.email.toLowerCase()
      ) {
        res.status(403).json({ message: 'Forbidden: cannot rate another tenant visit' });
        return;
      }

      if (visit.status !== 'Completed') {
        res.status(400).json({ message: 'Feedback can only be submitted for completed visits' });
        return;
      }

      if (visit.feedback?.rating) {
        res.status(409).json({ message: 'Feedback has already been submitted for this visit' });
        return;
      }

      visit.feedback = {
        rating,
        ...(comment ? { comment } : {}),
        submittedAt: new Date(),
      };
      await visit.save();

      res.json({ message: 'Visit feedback submitted', visit });
    } catch {
      res.status(500).json({ message: 'Unable to submit visit feedback' });
    }
  }
);

router.get(
  '/activity',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.id;
      const tenantEmail = req.user!.email.toLowerCase();
      const categoryFilter =
        typeof req.query.category === 'string' ? req.query.category.trim().toLowerCase() : '';

      if (
        categoryFilter &&
        !ACTIVITY_CATEGORIES.includes(categoryFilter as (typeof ACTIVITY_CATEGORIES)[number])
      ) {
        res.status(400).json({ message: 'Invalid activity category filter' });
        return;
      }

      const [userDoc, payments, applications, maintenanceRequests, visits] = await Promise.all([
        User.findById(tenantId).select('notificationPreferences').lean(),
        Payment.find({ tenant: tenantId }).sort({ updatedAt: -1, dueDate: -1 }).limit(5).lean(),
        Application.find({ applicant: tenantId })
          .populate('property', 'title')
          .sort({ updatedAt: -1 })
          .limit(5)
          .lean(),
        MaintenanceRequest.find({ tenant: tenantId }).sort({ updatedAt: -1 }).limit(5).lean(),
        Visit.find({ tenantEmail })
          .populate('property', 'title')
          .sort({ updatedAt: -1 })
          .limit(5)
          .lean(),
      ]);

      const prefs = {
        paymentReminders: true,
        applicationAlerts: true,
        maintenanceUpdates: true,
        ...(userDoc?.notificationPreferences ?? {}),
      };

      interface ActivityItem {
        id: string;
        category: 'payment' | 'application' | 'maintenance' | 'visit';
        severity: 'info' | 'warning' | 'success' | 'urgent';
        title: string;
        detail: string;
        link: string;
        timestamp: string;
      }

      const items: ActivityItem[] = [];

      if (prefs.paymentReminders) {
        for (const p of payments) {
          const ts = p.paidDate ?? p.updatedAt ?? p.dueDate;
          items.push({
            id: `pay-${String(p._id)}`,
            category: 'payment',
            severity: p.status === 'overdue' ? 'urgent' : p.status === 'pending' ? 'warning' : 'success',
            title:
              p.status === 'paid'
                ? `Rent payment of $${p.amount.toLocaleString()} confirmed`
                : `Rent invoice of $${p.amount.toLocaleString()} is ${p.status}`,
            detail: `Due ${new Date(p.dueDate).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })}`,
            link: '/dashboard/tenant/payments',
            timestamp: new Date(ts).toISOString(),
          });
        }
      }

      if (prefs.applicationAlerts) {
        for (const app of applications) {
          const propTitle = (app.property as { title?: string } | undefined)?.title ?? 'Property';
          items.push({
            id: `app-${String(app._id)}`,
            category: 'application',
            severity:
              app.status === 'approved'
                ? 'success'
                : app.status === 'rejected'
                ? 'urgent'
                : 'info',
            title: `Application for ${propTitle}`,
            detail: `Status: ${app.status.replace(/_/g, ' ')}`,
            link: '/dashboard/tenant/applications',
            timestamp: new Date(app.updatedAt ?? app.createdAt).toISOString(),
          });
        }
      }

      if (prefs.maintenanceUpdates) {
        for (const reqItem of maintenanceRequests) {
          items.push({
            id: `maint-${String(reqItem._id)}`,
            category: 'maintenance',
            severity:
              reqItem.status === 'resolved' || reqItem.status === 'closed'
                ? 'success'
                : reqItem.priority === 'urgent' || reqItem.priority === 'high'
                ? 'warning'
                : 'info',
            title: reqItem.title,
            detail: `Priority: ${reqItem.priority} · Status: ${reqItem.status.replace(/_/g, ' ')}`,
            link: '/dashboard/tenant/maintenance',
            timestamp: new Date(reqItem.updatedAt ?? reqItem.createdAt).toISOString(),
          });
        }
      }

      for (const v of visits) {
        const propTitle = (v.property as { title?: string } | undefined)?.title ?? 'Property Tour';
        items.push({
          id: `visit-${String(v._id)}`,
          category: 'visit',
          severity: v.status === 'Confirmed' ? 'success' : v.status === 'Cancelled' ? 'warning' : 'info',
          title: `Visit: ${propTitle}`,
          detail: `${new Date(v.visitDate).toLocaleDateString('en-US', { month: 'short', day: '2-digit' })} at ${v.timeSlot} (${v.status})`,
          link: '/dashboard/tenant/maintenance',
          timestamp: new Date(v.updatedAt ?? v.createdAt ?? v.visitDate).toISOString(),
        });
      }

      const filtered = categoryFilter
        ? items.filter((item) => item.category === categoryFilter)
        : items;

      filtered.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

      res.json({
        activity: filtered.slice(0, 12),
        preferencesApplied: prefs,
      });
    } catch {
      res.status(500).json({ message: 'Unable to load tenant activity feed' });
    }
  }
);

router.post(
  '/leases/:id/renewal-request',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const leaseId = String(req.params.id ?? '').trim();
      if (!Types.ObjectId.isValid(leaseId)) {
        res.status(400).json({ message: 'Invalid lease identifier' });
        return;
      }

      const action = typeof req.body?.action === 'string' ? req.body.action.trim().toLowerCase() : '';
      if (!RENEWAL_ACTIONS.includes(action as (typeof RENEWAL_ACTIONS)[number])) {
        res.status(400).json({ message: 'Action must be either renew or move_out' });
        return;
      }

      const termMonths = req.body?.termMonths !== undefined ? Number(req.body.termMonths) : 12;
      if (
        action === 'renew' &&
        !ALLOWED_RENEWAL_TERMS.includes(termMonths as (typeof ALLOWED_RENEWAL_TERMS)[number])
      ) {
        res.status(400).json({ message: 'Renewal term must be 6, 12, or 24 months' });
        return;
      }

      const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';
      if (note.length > 500) {
        res.status(400).json({ message: 'Note must be 500 characters or fewer' });
        return;
      }

      const lease = await Lease.findById(leaseId);
      if (!lease) {
        res.status(404).json({ message: 'Lease not found' });
        return;
      }

      if (req.user!.role !== 'admin' && String(lease.tenant) !== req.user!.id) {
        res.status(403).json({ message: 'Forbidden: cannot modify another tenant lease' });
        return;
      }

      if (lease.status !== 'active') {
        res.status(400).json({ message: 'Renewal or move-out requests require an active lease' });
        return;
      }

      if (lease.renewalStatus === 'requested' || lease.renewalStatus === 'move_out_notice') {
        res.status(409).json({ message: 'A renewal or move-out request is already pending for this lease' });
        return;
      }

      lease.renewalStatus = action === 'renew' ? 'requested' : 'move_out_notice';
      lease.renewalTermMonths = action === 'renew' ? termMonths : undefined;
      lease.renewalNote = note || undefined;
      lease.renewalRequestedAt = new Date();
      await lease.save();

      res.json({
        message:
          action === 'renew'
            ? `Lease renewal request for ${termMonths} months submitted`
            : 'Move-out notice submitted',
        lease,
      });
    } catch {
      res.status(500).json({ message: 'Unable to submit lease request' });
    }
  }
);

router.get(
  '/payments/:id/receipt',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const paymentId = String(req.params.id ?? '').trim();
      if (!Types.ObjectId.isValid(paymentId)) {
        res.status(400).json({ message: 'Invalid payment identifier' });
        return;
      }

      const payment = await Payment.findById(paymentId)
        .populate({
          path: 'lease',
          select: 'monthlyRent startDate endDate property',
          populate: { path: 'property', select: 'title address' },
        })
        .populate('tenant', 'name email')
        .populate('owner', 'name email')
        .lean();

      if (!payment) {
        res.status(404).json({ message: 'Payment record not found' });
        return;
      }

      const tenantField = payment.tenant as { _id?: unknown; name?: string; email?: string } | unknown;
      const tenantOwnerId =
        tenantField && typeof tenantField === 'object' && '_id' in tenantField
          ? String((tenantField as { _id: unknown })._id)
          : String(tenantField ?? '');

      if (req.user!.role !== 'admin' && tenantOwnerId !== req.user!.id) {
        res.status(403).json({ message: 'Forbidden: cannot access another tenant receipt' });
        return;
      }

      if (payment.status !== 'paid') {
        res.status(400).json({ message: 'Receipts are only available for paid rent invoices' });
        return;
      }

      const leaseObj = payment.lease as
        | {
            property?: {
              title?: string;
              address?: { street?: string; city?: string; state?: string; zipCode?: string };
            };
          }
        | undefined;
      const addr = leaseObj?.property?.address;
      const propertyAddress = addr
        ? [addr.street, addr.city, addr.state, addr.zipCode].filter(Boolean).join(', ')
        : '—';
      const ownerObj = payment.owner as { name?: string } | undefined;
      const tenantObj = payment.tenant as { name?: string; email?: string } | undefined;

      res.json({
        receipt: {
          receiptNumber: `RCPT-${String(payment._id).slice(-6).toUpperCase()}`,
          paymentId: String(payment._id),
          amount: payment.amount,
          dueDate: payment.dueDate,
          paidDate: payment.paidDate ?? payment.updatedAt,
          method: payment.method ?? 'card',
          transactionRef: payment.transactionRef ?? 'N/A',
          propertyTitle: leaseObj?.property?.title ?? 'Rental Property',
          propertyAddress,
          tenantName: tenantObj?.name ?? req.user!.name,
          tenantEmail: tenantObj?.email ?? req.user!.email,
          ownerName: ownerObj?.name ?? 'Property Owner',
        },
      });
    } catch {
      res.status(500).json({ message: 'Unable to load payment receipt' });
    }
  }
);

router.get(
  '/readiness',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user!.id;
      const [userDoc, savedCount, appsCount, leasesCount] = await Promise.all([
        User.findById(tenantId).select('name phone address emergencyContact').lean(),
        SavedProperty.countDocuments({ tenant: tenantId }),
        Application.countDocuments({ applicant: tenantId }),
        Lease.countDocuments({ tenant: tenantId, status: 'active' }),
      ]);

      const hasProfile = Boolean(userDoc?.name && userDoc?.phone && userDoc?.address);
      const hasEmergency = Boolean(userDoc?.emergencyContact?.name && userDoc?.emergencyContact?.phone);
      const checklist = [
        { id: 'profile', label: 'Complete profile & phone/address', done: hasProfile, link: '/dashboard/profile' },
        { id: 'emergency', label: 'Add emergency contact', done: hasEmergency, link: '#emergency-contact' },
        { id: 'saved', label: 'Save a favourite property', done: savedCount > 0, link: '/properties' },
        { id: 'application', label: 'Submit an application or hold active lease', done: appsCount > 0 || leasesCount > 0, link: '/dashboard/tenant/applications' },
      ];
      const completed = checklist.filter((c) => c.done).length;

      res.json({
        score: Math.round((completed / checklist.length) * 100),
        checklist,
        emergencyContact: userDoc?.emergencyContact ?? { name: '', relationship: '', phone: '' },
      });
    } catch {
      res.status(500).json({ message: 'Unable to load tenant readiness' });
    }
  }
);

router.put(
  '/readiness',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const relationship = typeof req.body?.relationship === 'string' ? req.body.relationship.trim() : '';
      const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';

      if (name.length < 2 || name.length > 100) {
        res.status(400).json({ message: 'Emergency contact name must be 2–100 characters' });
        return;
      }
      if (!/^[+\d\s()-]{7,20}$/.test(phone)) {
        res.status(400).json({ message: 'Please enter a valid emergency phone number' });
        return;
      }

      const updated = await User.findByIdAndUpdate(
        req.user!.id,
        { $set: { emergencyContact: { name, relationship, phone } } },
        { new: true }
      )
        .select('emergencyContact')
        .lean();

      res.json({
        message: 'Emergency contact saved',
        emergencyContact: updated?.emergencyContact ?? { name, relationship, phone },
      });
    } catch {
      res.status(500).json({ message: 'Unable to save emergency contact' });
    }
  }
);

router.get(
  '/preferences',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const userDoc = await User.findById(req.user!.id).select('housingPreferences').lean();
      const prefs = userDoc?.housingPreferences ?? {};

      const propFilter: Record<string, unknown> = { status: 'available' };
      if (prefs.preferredCity) {
        propFilter['address.city'] = {
          $regex: prefs.preferredCity.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
          $options: 'i',
        };
      }
      if (typeof prefs.maxBudget === 'number' && prefs.maxBudget > 0) {
        propFilter.price = { $lte: prefs.maxBudget };
      }
      if (typeof prefs.minBedrooms === 'number' && prefs.minBedrooms > 0) {
        propFilter.bedrooms = { $gte: prefs.minBedrooms };
      }

      const matches = await Property.find(propFilter)
        .select('title address price bedrooms bathrooms status')
        .sort({ price: 1 })
        .limit(3)
        .lean();

      res.json({
        housingPreferences: {
          preferredCity: prefs.preferredCity ?? '',
          maxBudget: prefs.maxBudget ?? 0,
          minBedrooms: prefs.minBedrooms ?? 1,
          petFriendly: Boolean(prefs.petFriendly),
        },
        matches,
      });
    } catch {
      res.status(500).json({ message: 'Unable to load housing preferences' });
    }
  }
);

router.put(
  '/preferences',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const preferredCity =
        typeof req.body?.preferredCity === 'string' ? req.body.preferredCity.trim() : '';
      const maxBudget = req.body?.maxBudget !== undefined ? Number(req.body.maxBudget) : 0;
      const minBedrooms = req.body?.minBedrooms !== undefined ? Number(req.body.minBedrooms) : 1;
      const petFriendly = Boolean(req.body?.petFriendly);

      if (preferredCity.length > 80) {
        res.status(400).json({ message: 'Preferred city must be 80 characters or fewer' });
        return;
      }
      if (!Number.isFinite(maxBudget) || maxBudget < 0) {
        res.status(400).json({ message: 'Max budget must be 0 or greater' });
        return;
      }
      if (!Number.isInteger(minBedrooms) || minBedrooms < 0 || minBedrooms > 20) {
        res.status(400).json({ message: 'Minimum bedrooms must be between 0 and 20' });
        return;
      }

      const updated = await User.findByIdAndUpdate(
        req.user!.id,
        {
          $set: {
            housingPreferences: { preferredCity, maxBudget, minBedrooms, petFriendly },
          },
        },
        { new: true }
      )
        .select('housingPreferences')
        .lean();

      res.json({
        message: 'Housing preferences updated',
        housingPreferences: updated?.housingPreferences ?? {
          preferredCity,
          maxBudget,
          minBedrooms,
          petFriendly,
        },
      });
    } catch {
      res.status(500).json({ message: 'Unable to save housing preferences' });
    }
  }
);

router.get(
  '/documents',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const documents = await TenantDocument.find({ tenant: req.user!.id })
        .sort({ createdAt: -1 })
        .lean();
      res.json({ documents });
    } catch {
      res.status(500).json({ message: 'Unable to load tenant documents' });
    }
  }
);

router.post(
  '/documents',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const category = typeof req.body?.category === 'string' ? req.body.category.trim().toLowerCase() : 'other';
      const fileUrl = typeof req.body?.fileUrl === 'string' ? req.body.fileUrl.trim() : '';
      const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';

      if (title.length < 2 || title.length > 120) {
        res.status(400).json({ message: 'Document title must be 2–120 characters' });
        return;
      }
      if (!DOC_CATEGORIES.includes(category as (typeof DOC_CATEGORIES)[number])) {
        res.status(400).json({ message: 'Invalid document category' });
        return;
      }
      if (!/^https?:\/\/.+|^\/uploads\/.+/i.test(fileUrl) || fileUrl.length > 500) {
        res.status(400).json({ message: 'Provide a valid document URL (https:// or /uploads/)' });
        return;
      }
      if (notes.length > 300) {
        res.status(400).json({ message: 'Notes must be 300 characters or fewer' });
        return;
      }

      const document = await TenantDocument.create({
        tenant: req.user!.id,
        title,
        category,
        fileUrl,
        ...(notes ? { notes } : {}),
      });

      res.status(201).json({ message: 'Document added to vault', document });
    } catch {
      res.status(500).json({ message: 'Unable to save document' });
    }
  }
);

router.delete(
  '/documents/:id',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      if (!Types.ObjectId.isValid(id)) {
        res.status(400).json({ message: 'Invalid document identifier' });
        return;
      }

      const deleted = await TenantDocument.findOneAndDelete({ _id: id, tenant: req.user!.id });
      if (!deleted) {
        res.status(404).json({ message: 'Document not found' });
        return;
      }

      res.json({ message: 'Document removed', id });
    } catch {
      res.status(500).json({ message: 'Unable to remove document' });
    }
  }
);

router.get(
  '/messages',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const messages = await TenantMessage.find({ tenant: req.user!.id })
        .sort({ createdAt: -1 })
        .limit(10)
        .lean();
      res.json({ messages });
    } catch {
      res.status(500).json({ message: 'Unable to load tenant messages' });
    }
  }
);

router.post(
  '/messages',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
      const category = typeof req.body?.category === 'string' ? req.body.category.trim().toLowerCase() : 'general';
      const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';

      if (subject.length < 3 || subject.length > 120) {
        res.status(400).json({ message: 'Subject must be 3–120 characters' });
        return;
      }
      if (!MESSAGE_CATEGORIES.includes(category as (typeof MESSAGE_CATEGORIES)[number])) {
        res.status(400).json({ message: 'Invalid message category' });
        return;
      }
      if (message.length < 5 || message.length > 1000) {
        res.status(400).json({ message: 'Message must be 5–1000 characters' });
        return;
      }

      const created = await TenantMessage.create({
        tenant: req.user!.id,
        subject,
        category,
        message,
        status: 'sent',
      });

      res.status(201).json({ message: 'Message sent to property team', item: created });
    } catch {
      res.status(500).json({ message: 'Unable to send message' });
    }
  }
);

router.get(
  '/recently-viewed',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const userDoc = await User.findById(req.user!.id)
        .select('recentlyViewed')
        .populate({ path: 'recentlyViewed.property', select: 'title address price bedrooms bathrooms status images', match: { reportHold: null } })
        .lean();

      const items = (userDoc?.recentlyViewed ?? [])
        .filter((entry) => Boolean(entry.property))
        .sort((a, b) => new Date(b.viewedAt).getTime() - new Date(a.viewedAt).getTime())
        .slice(0, 8);

      res.json({ recentlyViewed: items });
    } catch {
      res.status(500).json({ message: 'Unable to load recently viewed properties' });
    }
  }
);

router.post(
  '/recently-viewed',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const propertyId = typeof req.body?.propertyId === 'string' ? req.body.propertyId.trim() : '';
      if (!Types.ObjectId.isValid(propertyId)) {
        res.status(400).json({ message: 'Invalid property identifier' });
        return;
      }

      const exists = await Property.findById(propertyId).select('_id').lean();
      if (!exists) {
        res.status(404).json({ message: 'Property not found' });
        return;
      }

      await User.updateOne(
        { _id: req.user!.id },
        { $pull: { recentlyViewed: { property: new Types.ObjectId(propertyId) } } }
      );
      await User.updateOne(
        { _id: req.user!.id },
        {
          $push: {
            recentlyViewed: {
              $each: [{ property: new Types.ObjectId(propertyId), viewedAt: new Date() }],
              $position: 0,
              $slice: 8,
            },
          },
        }
      );

      res.status(201).json({ message: 'View recorded' });
    } catch {
      res.status(500).json({ message: 'Unable to record property view' });
    }
  }
);

router.delete(
  '/recently-viewed',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      await User.updateOne({ _id: req.user!.id }, { $set: { recentlyViewed: [] } });
      res.json({ message: 'Recently viewed history cleared' });
    } catch {
      res.status(500).json({ message: 'Unable to clear recently viewed history' });
    }
  }
);

router.get('/properties/:propertyId/reviews', async (req, res: Response) => {
  try {
    const propertyId = String(req.params.propertyId ?? '').trim();
    if (!Types.ObjectId.isValid(propertyId)) {
      res.status(400).json({ message: 'Invalid property identifier' });
      return;
    }

    const reviews = await PropertyReview.find({ property: propertyId })
      .populate('tenant', 'name')
      .sort({ createdAt: -1 })
      .lean();

    const total = reviews.length;
    const averageRating =
      total > 0
        ? Math.round((reviews.reduce((sum, r) => sum + (r.rating || 0), 0) / total) * 10) / 10
        : 0;

    res.json({ reviews, averageRating, total });
  } catch {
    res.status(500).json({ message: 'Unable to load property reviews' });
  }
});

router.post(
  '/properties/:propertyId/reviews',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const propertyId = String(req.params.propertyId ?? '').trim();
      if (!Types.ObjectId.isValid(propertyId)) {
        res.status(400).json({ message: 'Invalid property identifier' });
        return;
      }

      const rating = Number(req.body?.rating);
      const comment = typeof req.body?.comment === 'string' ? req.body.comment.trim() : '';

      if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        res.status(400).json({ message: 'Rating must be a whole number from 1 to 5' });
        return;
      }
      if (comment.length < 5 || comment.length > 600) {
        res.status(400).json({ message: 'Review comment must be 5–600 characters' });
        return;
      }

      const prop = await Property.findById(propertyId).select('_id').lean();
      if (!prop) {
        res.status(404).json({ message: 'Property not found' });
        return;
      }

      const existing = await PropertyReview.findOne({
        property: propertyId,
        tenant: req.user!.id,
      }).lean();
      if (existing) {
        res.status(409).json({ message: 'You have already reviewed this property' });
        return;
      }

      const review = await PropertyReview.create({
        property: propertyId,
        tenant: req.user!.id,
        rating,
        comment,
      });

      res.status(201).json({ message: 'Review submitted', review });
    } catch (error) {
      if ((error as { code?: number }).code === 11000) {
        res.status(409).json({ message: 'You have already reviewed this property' });
        return;
      }
      res.status(500).json({ message: 'Unable to submit review' });
    }
  }
);

router.delete(
  '/reviews/:id',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      if (!Types.ObjectId.isValid(id)) {
        res.status(400).json({ message: 'Invalid review identifier' });
        return;
      }

      const review = await PropertyReview.findById(id);
      if (!review) {
        res.status(404).json({ message: 'Review not found' });
        return;
      }
      if (req.user!.role !== 'admin' && String(review.tenant) !== req.user!.id) {
        res.status(403).json({ message: 'Forbidden: cannot delete another tenant review' });
        return;
      }

      await PropertyReview.deleteOne({ _id: id });
      res.json({ message: 'Review deleted', id });
    } catch {
      res.status(500).json({ message: 'Unable to delete review' });
    }
  }
);

router.get(
  '/local-services',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const [activeLease, userDoc] = await Promise.all([
        Lease.findOne({ tenant: req.user!.id, status: 'active' })
          .populate('property', 'title address')
          .lean(),
        User.findById(req.user!.id).select('localContacts').lean(),
      ]);

      const prop = activeLease?.property as
        | { title?: string; address?: { city?: string; state?: string } }
        | undefined;
      const city = prop?.address?.city ?? 'Your Area';

      const utilities = [
        { label: `${city} Electric Power`, category: 'Electricity', phone: '1-800-555-0140' },
        { label: `${city} Water & Sewer`, category: 'Water', phone: '1-800-555-0155' },
        { label: 'Natural Gas & Heating', category: 'Gas', phone: '1-800-555-0172' },
        { label: 'Municipal Trash & Recycling', category: 'Sanitation', phone: '311' },
        { label: '24/7 Emergency Dispatch', category: 'Emergency', phone: '911' },
      ];

      res.json({
        city,
        utilities,
        customContacts: userDoc?.localContacts ?? [],
      });
    } catch {
      res.status(500).json({ message: 'Unable to load local utility contacts' });
    }
  }
);

router.post(
  '/local-services',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const label = typeof req.body?.label === 'string' ? req.body.label.trim() : '';
      const category = typeof req.body?.category === 'string' ? req.body.category.trim() : 'Utility';
      const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';

      if (label.length < 2 || label.length > 80) {
        res.status(400).json({ message: 'Contact label must be 2–80 characters' });
        return;
      }
      if (!/^[+\d\s()-]{3,25}$/.test(phone)) {
        res.status(400).json({ message: 'Please enter a valid phone number' });
        return;
      }

      const contact = {
        _id: new Types.ObjectId(),
        label,
        category: category.slice(0, 40) || 'Utility',
        phone,
      };

      await User.updateOne(
        { _id: req.user!.id },
        { $push: { localContacts: { $each: [contact], $slice: 15 } } }
      );

      res.status(201).json({ message: 'Local contact saved', contact });
    } catch {
      res.status(500).json({ message: 'Unable to save local contact' });
    }
  }
);

router.delete(
  '/local-services/:contactId',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const contactId = String(req.params.contactId ?? '').trim();
      if (!Types.ObjectId.isValid(contactId)) {
        res.status(400).json({ message: 'Invalid contact identifier' });
        return;
      }

      await User.updateOne(
        { _id: req.user!.id },
        { $pull: { localContacts: { _id: new Types.ObjectId(contactId) } } }
      );
      res.json({ message: 'Local contact removed', contactId });
    } catch {
      res.status(500).json({ message: 'Unable to remove local contact' });
    }
  }
);

router.get(
  '/enquiries',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const enquiries = await Lead.find({ email: req.user!.email.toLowerCase() })
        .populate('interestedProperty', 'title address price')
        .populate('agent', 'name email')
        .sort({ createdAt: -1 })
        .lean();
      res.json({ enquiries });
    } catch {
      res.status(500).json({ message: 'Unable to load property enquiries' });
    }
  }
);

router.post(
  '/enquiries',
  protect,
  authorize('tenant', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const propertyId = typeof req.body?.propertyId === 'string' ? req.body.propertyId.trim() : '';
      const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
      const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';

      if (!Types.ObjectId.isValid(propertyId)) {
        res.status(400).json({ message: 'Invalid property identifier' });
        return;
      }
      if (message.length < 5 || message.length > 500) {
        res.status(400).json({ message: 'Enquiry message must be 5–500 characters' });
        return;
      }
      if (phone && !/^[+\d\s()-]{7,20}$/.test(phone)) {
        res.status(400).json({ message: 'Please enter a valid phone number' });
        return;
      }

      const property = await Property.findById(propertyId).lean();
      if (!property) {
        res.status(404).json({ message: 'Property not found' });
        return;
      }

      const email = req.user!.email.toLowerCase();
      const duplicate = await Lead.findOne({
        email,
        interestedProperty: propertyId,
        status: { $in: ['New', 'Contacted', 'Interested'] },
      }).lean();
      if (duplicate) {
        res.status(409).json({ message: 'You already have an active enquiry for this property' });
        return;
      }

      const assignee = property.agent ?? property.owner;
      const enquiry = await Lead.create({
        agent: assignee,
        name: req.user!.name,
        email,
        ...(phone ? { phone } : {}),
        interestedProperty: propertyId,
        source: 'Tenant Portal',
        status: 'New',
        notes: message,
      });

      res.status(201).json({ message: 'Property enquiry submitted', enquiry });
    } catch {
      res.status(500).json({ message: 'Unable to submit property enquiry' });
    }
  }
);

export default router;
