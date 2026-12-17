import { Router, Response } from 'express';
import { authorize, AuthRequest, protect } from '../middleware/auth.js';
import { Property } from '../models/Property.js';
import { Application } from '../models/Application.js';
import { Lease } from '../models/Lease.js';
import { MaintenanceRequest } from '../models/MaintenanceRequest.js';
import { Lead, LeadStatus } from '../models/Lead.js';
import { Visit, VisitStatus } from '../models/Visit.js';
import { Agreement, AGREEMENT_TRANSITIONS, AgreementStatus } from '../models/Agreement.js';
import { Payment } from '../models/Payment.js';

const VALID_LEAD_STATUSES: LeadStatus[] = ['New', 'Contacted', 'Interested', 'Converted', 'Lost'];
const VALID_VISIT_STATUSES: VisitStatus[] = ['Pending', 'Confirmed', 'Cancelled', 'Completed'];
const VALID_AGREEMENT_STATUSES: AgreementStatus[] = ['Draft', 'Pending', 'Active', 'Expired', 'Terminated'];
const VALID_TIME_SLOTS = ['09:00 AM', '10:30 AM', '01:00 PM', '03:00 PM', '05:00 PM'];

const router = Router();

router.get('/dashboard', protect, authorize('agent'), async (req: AuthRequest, res: Response) => {
  try {
    const agentId = req.user!.id;

    const assignedProperties = await Property.find({ agent: agentId })
      .select('title address price type bedrooms bathrooms status')
      .sort({ updatedAt: -1 })
      .limit(6)
      .lean();

    const assignedPropertyIds = assignedProperties.map((p) => p._id);
    const assignedPropertyCount = await Property.countDocuments({ agent: agentId });

    const [activeLeadCount, pendingEnquiryCount, completedEnquiryCount, recentApplications, recentLeases, openMaintenance] =
      await Promise.all([
        Application.countDocuments({
          property: { $in: assignedPropertyIds },
          status: { $in: ['submitted', 'under_review'] },
        }),
        Application.countDocuments({
          property: { $in: assignedPropertyIds },
          status: 'submitted',
        }),
        Application.countDocuments({
          property: { $in: assignedPropertyIds },
          status: { $in: ['approved', 'rejected'] },
        }),
        Application.find({ property: { $in: assignedPropertyIds } })
          .populate('applicant', 'name email')
          .populate('property', 'title')
          .sort({ updatedAt: -1 })
          .limit(5)
          .lean(),
        Lease.find({ agent: agentId })
          .populate('tenant', 'name email')
          .populate('property', 'title')
          .sort({ updatedAt: -1 })
          .limit(5)
          .lean(),
        MaintenanceRequest.find({ assignedAgent: agentId })
          .populate('property', 'title')
          .sort({ updatedAt: -1 })
          .limit(5)
          .lean(),
      ]);

    const upcomingVisits = recentApplications
      .filter((app) => app.moveInDate && new Date(app.moveInDate) >= new Date())
      .slice(0, 5)
      .map((app) => ({
        id: String(app._id),
        clientName: (app.applicant as { name?: string } | null)?.name || 'Prospective Tenant',
        propertyTitle: (app.property as { title?: string } | null)?.title || 'Assigned Property',
        scheduledAt: app.moveInDate,
        status: app.status,
      }));

    const recentActivity = [
      ...recentLeases.map((lease) => ({
        id: `lease-${lease._id}`,
        title: `Lease ${lease.status} for ${(lease.property as { title?: string } | null)?.title || 'Property'}`,
        actor: (lease.tenant as { name?: string } | null)?.name || 'Tenant',
        timestamp: lease.updatedAt,
        status: lease.status,
      })),
      ...openMaintenance.map((reqItem) => ({
        id: `maint-${reqItem._id}`,
        title: reqItem.title,
        actor: (reqItem.property as { title?: string } | null)?.title || 'Property',
        timestamp: reqItem.updatedAt,
        status: reqItem.status,
      })),
    ]
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 6);

    const recentClientInteractions = recentApplications.map((app) => ({
      id: String(app._id),
      clientName: (app.applicant as { name?: string } | null)?.name || 'Applicant',
      clientEmail: (app.applicant as { email?: string } | null)?.email || '',
      propertyTitle: (app.property as { title?: string } | null)?.title || 'Property',
      status: app.status,
      updatedAt: app.updatedAt,
    }));

    res.json({
      agent: {
        id: req.user!.id,
        name: req.user!.name,
        email: req.user!.email,
      },
      summary: {
        assignedPropertyCount,
        activeLeadCount,
        upcomingVisitCount: upcomingVisits.length,
        pendingEnquiryCount,
        completedEnquiryCount,
      },
      assignedProperties,
      upcomingVisits,
      recentActivity,
      recentClientInteractions,
    });
  } catch (error) {
    res.status(500).json({ message: (error as Error).message });
  }
});

router.get('/properties', protect, authorize('agent'), async (req: AuthRequest, res: Response) => {
  try {
    const agentId = req.user!.id;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 9));
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';

    const filter: Record<string, unknown> = { agent: agentId };
    if (status && ['available', 'rented', 'maintenance', 'pending_approval'].includes(status)) {
      filter.status = status;
    }
    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ title: regex }, { 'address.city': regex }, { 'address.street': regex }];
    }

    const [properties, total] = await Promise.all([
      Property.find(filter)
        .select('title address price type bedrooms bathrooms areaSqFt status images createdAt updatedAt')
        .sort({ updatedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Property.countDocuments(filter),
    ]);

    res.json({
      properties,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    res.status(500).json({ message: (error as Error).message });
  }
});

router.get('/leads', protect, authorize('agent'), async (req: AuthRequest, res: Response) => {
  try {
    const agentId = req.user!.id;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';

    const filter: Record<string, unknown> = { agent: agentId };
    if (status && VALID_LEAD_STATUSES.includes(status as LeadStatus)) {
      filter.status = status;
    }
    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: regex }, { email: regex }, { phone: regex }, { source: regex }];
    }

    const [leads, total] = await Promise.all([
      Lead.find(filter)
        .populate('interestedProperty', 'title address.city price')
        .sort({ updatedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Lead.countDocuments(filter),
    ]);

    res.json({
      leads,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    res.status(500).json({ message: (error as Error).message });
  }
});

router.get('/leads/:id', protect, authorize('agent'), async (req: AuthRequest, res: Response) => {
  try {
    const lead = await Lead.findOne({ _id: req.params.id, agent: req.user!.id })
      .populate('interestedProperty', 'title address price')
      .lean();
    if (!lead) {
      res.status(404).json({ message: 'Lead not found' });
      return;
    }
    res.json({ lead });
  } catch (error) {
    res.status(500).json({ message: (error as Error).message });
  }
});

router.post('/leads', protect, authorize('agent'), async (req: AuthRequest, res: Response) => {
  try {
    const { name, email, phone, interestedProperty, source, status, lastContactDate, followUpDate, notes } =
      req.body as Record<string, unknown>;

    if (typeof name !== 'string' || !name.trim() || typeof email !== 'string' || !email.includes('@')) {
      res.status(400).json({ message: 'Valid name and email are required' });
      return;
    }
    if (status && !VALID_LEAD_STATUSES.includes(status as LeadStatus)) {
      res.status(400).json({ message: 'Invalid lead status' });
      return;
    }

    const lead = await Lead.create({
      agent: req.user!.id,
      name: name.trim(),
      email: email.trim().toLowerCase(),
      phone: typeof phone === 'string' ? phone.trim() : undefined,
      interestedProperty: interestedProperty || undefined,
      source: typeof source === 'string' && source.trim() ? source.trim() : 'Website',
      status: (status as LeadStatus) || 'New',
      lastContactDate: lastContactDate ? new Date(String(lastContactDate)) : undefined,
      followUpDate: followUpDate ? new Date(String(followUpDate)) : undefined,
      notes: typeof notes === 'string' ? notes.trim() : undefined,
    });

    res.status(201).json({ lead });
  } catch (error) {
    res.status(400).json({ message: (error as Error).message });
  }
});

router.patch('/leads/:id', protect, authorize('agent'), async (req: AuthRequest, res: Response) => {
  try {
    const updates: Record<string, unknown> = {};
    const allowed = ['name', 'email', 'phone', 'interestedProperty', 'source', 'status', 'lastContactDate', 'followUpDate', 'notes'];

    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        updates[key] = req.body[key];
      }
    }

    if (updates.status && !VALID_LEAD_STATUSES.includes(updates.status as LeadStatus)) {
      res.status(400).json({ message: 'Invalid lead status' });
      return;
    }
    if (updates.email !== undefined && (typeof updates.email !== 'string' || !updates.email.includes('@'))) {
      res.status(400).json({ message: 'Valid email is required' });
      return;
    }

    const lead = await Lead.findOneAndUpdate(
      { _id: req.params.id, agent: req.user!.id },
      updates,
      { new: true, runValidators: true }
    ).populate('interestedProperty', 'title address.city price');

    if (!lead) {
      res.status(404).json({ message: 'Lead not found' });
      return;
    }

    res.json({ lead });
  } catch (error) {
    res.status(400).json({ message: (error as Error).message });
  }
});

router.get('/visits', protect, authorize('agent'), async (req: AuthRequest, res: Response) => {
  try {
    const agentId = req.user!.id;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const date = typeof req.query.date === 'string' ? req.query.date.trim() : '';

    const filter: Record<string, unknown> = { agent: agentId };
    if (status && VALID_VISIT_STATUSES.includes(status as VisitStatus)) {
      filter.status = status;
    }
    if (date) {
      const start = new Date(date);
      if (!Number.isNaN(start.getTime())) {
        const end = new Date(start);
        end.setDate(end.getDate() + 1);
        filter.visitDate = { $gte: start, $lt: end };
      }
    }
    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ tenantName: regex }, { tenantEmail: regex }, { timeSlot: regex }];
    }

    const [visits, total] = await Promise.all([
      Visit.find(filter)
        .populate('property', 'title address.city address.street price')
        .sort({ visitDate: 1, timeSlot: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Visit.countDocuments(filter),
    ]);

    res.json({
      visits,
      availableTimeSlots: VALID_TIME_SLOTS,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    res.status(500).json({ message: (error as Error).message });
  }
});

router.get('/visits/:id', protect, authorize('agent'), async (req: AuthRequest, res: Response) => {
  try {
    const visit = await Visit.findOne({ _id: req.params.id, agent: req.user!.id })
      .populate('property', 'title address price')
      .lean();
    if (!visit) {
      res.status(404).json({ message: 'Visit not found' });
      return;
    }
    res.json({ visit });
  } catch (error) {
    res.status(500).json({ message: (error as Error).message });
  }
});

router.post('/visits', protect, authorize('agent'), async (req: AuthRequest, res: Response) => {
  try {
    const { property, tenantName, tenantEmail, tenantPhone, visitDate, timeSlot, status, notes } =
      req.body as Record<string, unknown>;

    if (!property || typeof tenantName !== 'string' || !tenantName.trim() || typeof tenantEmail !== 'string' || !tenantEmail.includes('@')) {
      res.status(400).json({ message: 'Property, valid tenant name, and tenant email are required' });
      return;
    }
    if (typeof timeSlot !== 'string' || !VALID_TIME_SLOTS.includes(timeSlot)) {
      res.status(400).json({ message: 'Invalid time slot' });
      return;
    }
    const parsedDate = new Date(String(visitDate));
    if (!visitDate || Number.isNaN(parsedDate.getTime())) {
      res.status(400).json({ message: 'Valid visit date is required' });
      return;
    }

    const assignedProperty = await Property.findOne({ _id: property, agent: req.user!.id }).lean();
    if (!assignedProperty) {
      res.status(403).json({ message: 'Property is not assigned to you' });
      return;
    }

    const targetStatus: VisitStatus =
      status && VALID_VISIT_STATUSES.includes(status as VisitStatus) ? (status as VisitStatus) : 'Pending';

    if (targetStatus === 'Confirmed') {
      const conflict = await Visit.findOne({
        property,
        visitDate: parsedDate,
        timeSlot,
        status: 'Confirmed',
      }).lean();
      if (conflict) {
        res.status(409).json({ message: 'Conflicting confirmed visit already exists for this slot' });
        return;
      }
    }

    const visit = await Visit.create({
      agent: req.user!.id,
      property,
      tenantName: tenantName.trim(),
      tenantEmail: tenantEmail.trim().toLowerCase(),
      tenantPhone: typeof tenantPhone === 'string' ? tenantPhone.trim() : undefined,
      visitDate: parsedDate,
      timeSlot,
      status: targetStatus,
      notes: typeof notes === 'string' ? notes.trim() : undefined,
      history: [{ status: targetStatus, changedBy: req.user!.id, changedAt: new Date(), note: 'Visit scheduled' }],
    });

    res.status(201).json({ visit });
  } catch (error) {
    res.status(400).json({ message: (error as Error).message });
  }
});

router.patch('/visits/:id', protect, authorize('agent'), async (req: AuthRequest, res: Response) => {
  try {
    const existing = await Visit.findOne({ _id: req.params.id, agent: req.user!.id });
    if (!existing) {
      res.status(404).json({ message: 'Visit not found' });
      return;
    }

    const nextStatus = req.body.status as VisitStatus | undefined;
    if (nextStatus && !VALID_VISIT_STATUSES.includes(nextStatus)) {
      res.status(400).json({ message: 'Invalid visit status' });
      return;
    }

    if (nextStatus === 'Confirmed') {
      const conflict = await Visit.findOne({
        _id: { $ne: existing._id },
        property: existing.property,
        visitDate: existing.visitDate,
        timeSlot: existing.timeSlot,
        status: 'Confirmed',
      }).lean();
      if (conflict) {
        res.status(409).json({ message: 'Conflicting confirmed visit already exists for this slot' });
        return;
      }
    }

    if (nextStatus) existing.status = nextStatus;
    if (req.body.notes !== undefined) existing.notes = String(req.body.notes);
    if (nextStatus) {
      existing.history.push({
        status: nextStatus,
        changedBy: req.user!.id as unknown as typeof existing.agent,
        changedAt: new Date(),
        note: typeof req.body.note === 'string' ? req.body.note : `Status updated to ${nextStatus}`,
      });
    }

    await existing.save();
    res.json({ visit: existing });
  } catch (error) {
    res.status(400).json({ message: (error as Error).message });
  }
});

router.get('/agreements', protect, authorize('agent'), async (req: AuthRequest, res: Response) => {
  try {
    const agentId = req.user!.id;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';

    const filter: Record<string, unknown> = { agent: agentId };
    if (status && VALID_AGREEMENT_STATUSES.includes(status as AgreementStatus)) {
      filter.status = status;
    }
    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ tenantName: regex }, { tenantEmail: regex }];
    }

    const [agreements, total] = await Promise.all([
      Agreement.find(filter)
        .populate('property', 'title address.city address.street')
        .sort({ updatedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Agreement.countDocuments(filter),
    ]);

    res.json({
      agreements,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    res.status(500).json({ message: (error as Error).message });
  }
});

router.get('/agreements/:id', protect, authorize('agent'), async (req: AuthRequest, res: Response) => {
  try {
    const agreement = await Agreement.findOne({ _id: req.params.id, agent: req.user!.id })
      .populate('property', 'title address price')
      .lean();
    if (!agreement) {
      res.status(404).json({ message: 'Rental agreement not found' });
      return;
    }
    res.json({ agreement });
  } catch (error) {
    res.status(500).json({ message: (error as Error).message });
  }
});

router.post('/agreements', protect, authorize('agent'), async (req: AuthRequest, res: Response) => {
  try {
    const {
      property,
      tenantName,
      tenantEmail,
      tenantPhone,
      monthlyRent,
      securityDeposit,
      startDate,
      endDate,
      status,
      documentRef,
      notes,
    } = req.body as Record<string, unknown>;

    if (!property || typeof tenantName !== 'string' || !tenantName.trim() || typeof tenantEmail !== 'string' || !tenantEmail.includes('@')) {
      res.status(400).json({ message: 'Property, valid tenant name, and tenant email are required' });
      return;
    }

    const rentNum = Number(monthlyRent);
    const depositNum = Number(securityDeposit);
    if (Number.isNaN(rentNum) || rentNum < 0 || Number.isNaN(depositNum) || depositNum < 0) {
      res.status(400).json({ message: 'Valid non-negative monthlyRent and securityDeposit are required' });
      return;
    }

    const start = new Date(String(startDate));
    const end = new Date(String(endDate));
    if (!startDate || !endDate || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      res.status(400).json({ message: 'Valid startDate and endDate (endDate after startDate) are required' });
      return;
    }

    const targetStatus: AgreementStatus =
      status && VALID_AGREEMENT_STATUSES.includes(status as AgreementStatus) ? (status as AgreementStatus) : 'Draft';

    const assignedProperty = await Property.findOne({ _id: property, agent: req.user!.id }).lean();
    if (!assignedProperty) {
      res.status(403).json({ message: 'Property is not assigned to you' });
      return;
    }

    const agreement = await Agreement.create({
      agent: req.user!.id,
      property,
      tenantName: tenantName.trim(),
      tenantEmail: tenantEmail.trim().toLowerCase(),
      tenantPhone: typeof tenantPhone === 'string' ? tenantPhone.trim() : undefined,
      monthlyRent: rentNum,
      securityDeposit: depositNum,
      startDate: start,
      endDate: end,
      status: targetStatus,
      documentRef: documentRef && typeof documentRef === 'object' ? documentRef : undefined,
      notes: typeof notes === 'string' ? notes.trim() : undefined,
    });

    res.status(201).json({ agreement });
  } catch (error) {
    res.status(400).json({ message: (error as Error).message });
  }
});

router.patch('/agreements/:id', protect, authorize('agent'), async (req: AuthRequest, res: Response) => {
  try {
    const existing = await Agreement.findOne({ _id: req.params.id, agent: req.user!.id });
    if (!existing) {
      res.status(404).json({ message: 'Rental agreement not found' });
      return;
    }

    const nextStatus = req.body.status as AgreementStatus | undefined;
    if (nextStatus !== undefined) {
      if (!VALID_AGREEMENT_STATUSES.includes(nextStatus)) {
        res.status(400).json({ message: 'Invalid agreement status' });
        return;
      }
      if (nextStatus !== existing.status && !AGREEMENT_TRANSITIONS[existing.status].includes(nextStatus)) {
        res.status(400).json({ message: `Cannot transition from ${existing.status} to ${nextStatus}` });
        return;
      }
      existing.status = nextStatus;
    }

    if (req.body.monthlyRent !== undefined) {
      const rent = Number(req.body.monthlyRent);
      if (Number.isNaN(rent) || rent < 0) {
        res.status(400).json({ message: 'Invalid monthlyRent' });
        return;
      }
      existing.monthlyRent = rent;
    }

    if (req.body.securityDeposit !== undefined) {
      const deposit = Number(req.body.securityDeposit);
      if (Number.isNaN(deposit) || deposit < 0) {
        res.status(400).json({ message: 'Invalid securityDeposit' });
        return;
      }
      existing.securityDeposit = deposit;
    }

    if (req.body.notes !== undefined) existing.notes = String(req.body.notes);
    if (req.body.documentRef !== undefined) existing.documentRef = req.body.documentRef;

    await existing.save();
    res.json({ agreement: existing });
  } catch (error) {
    res.status(400).json({ message: (error as Error).message });
  }
});

router.get('/payments', protect, authorize('agent'), async (req: AuthRequest, res: Response) => {
  try {
    const agentId = req.user!.id;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const status = typeof req.query.status === 'string' ? req.query.status.trim().toLowerCase() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const assignedProps = await Property.find({ agent: agentId }).select('_id').lean();
    const propIds = assignedProps.map((p) => p._id);
    const authorizedLeases = await Lease.find({
      $or: [{ agent: agentId }, { property: { $in: propIds } }],
    })
      .select('_id')
      .lean();
    const leaseIds = authorizedLeases.map((l) => l._id);

    const filter: Record<string, unknown> = { lease: { $in: leaseIds } };
    if (status && ['paid', 'pending', 'overdue', 'failed', 'refunded'].includes(status)) {
      filter.status = status;
    }
    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ transactionRef: regex }, { method: regex }];
    }

    const [payments, total] = await Promise.all([
      Payment.find(filter)
        .populate({
          path: 'lease',
          select: 'monthlyRent startDate endDate property',
          populate: { path: 'property', select: 'title address.city' },
        })
        .populate('tenant', 'name email')
        .sort({ dueDate: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Payment.countDocuments(filter),
    ]);

    res.json({
      payments,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    res.status(500).json({ message: (error as Error).message });
  }
});

router.get('/payments/:id', protect, authorize('agent'), async (req: AuthRequest, res: Response) => {
  try {
    const agentId = req.user!.id;
    const assignedProps = await Property.find({ agent: agentId }).select('_id').lean();
    const propIds = assignedProps.map((p) => p._id);
    const authorizedLeases = await Lease.find({
      $or: [{ agent: agentId }, { property: { $in: propIds } }],
    })
      .select('_id')
      .lean();
    const leaseIds = authorizedLeases.map((l) => String(l._id));

    const payment = await Payment.findOne({ _id: req.params.id, lease: { $in: leaseIds } })
      .populate({
        path: 'lease',
        select: 'monthlyRent startDate endDate property',
        populate: { path: 'property', select: 'title address' },
      })
      .populate('tenant', 'name email')
      .lean();

    if (!payment) {
      res.status(404).json({ message: 'Payment record not found' });
      return;
    }

    res.json({ payment });
  } catch (error) {
    res.status(500).json({ message: (error as Error).message });
  }
});

router.get('/payments/:id/receipt', protect, authorize('agent'), async (req: AuthRequest, res: Response) => {
  try {
    const agentId = req.user!.id;
    const assignedProps = await Property.find({ agent: agentId }).select('_id').lean();
    const propIds = assignedProps.map((p) => p._id);
    const authorizedLeases = await Lease.find({
      $or: [{ agent: agentId }, { property: { $in: propIds } }],
    })
      .select('_id')
      .lean();
    const leaseIds = authorizedLeases.map((l) => String(l._id));

    const payment = await Payment.findOne({ _id: req.params.id, lease: { $in: leaseIds } })
      .populate({
        path: 'lease',
        select: 'monthlyRent startDate endDate property',
        populate: { path: 'property', select: 'title address' },
      })
      .populate('tenant', 'name email')
      .lean();

    if (!payment) {
      res.status(404).json({ message: 'Payment record not found' });
      return;
    }

    if (payment.status !== 'paid') {
      res.status(400).json({ message: 'Receipt is only available for paid payments' });
      return;
    }

    res.json({
      receipt: {
        receiptNumber: `RCP-${String(payment._id).slice(-8).toUpperCase()}`,
        paymentId: payment._id,
        transactionRef: payment.transactionRef || null,
        amount: payment.amount,
        paidDate: payment.paidDate || payment.updatedAt,
        method: payment.method || 'N/A',
        tenant: payment.tenant,
        lease: payment.lease,
      },
    });
  } catch (error) {
    res.status(500).json({ message: (error as Error).message });
  }
});

export default router;
