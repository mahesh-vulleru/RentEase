import { Router, Response } from 'express';
import { authorize, AuthRequest, protect } from '../middleware/auth.js';
import { Property } from '../models/Property.js';
import { Application } from '../models/Application.js';
import { Lease } from '../models/Lease.js';
import { MaintenanceRequest } from '../models/MaintenanceRequest.js';
import { Lead, LeadStatus } from '../models/Lead.js';

const VALID_LEAD_STATUSES: LeadStatus[] = ['New', 'Contacted', 'Interested', 'Converted', 'Lost'];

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

    const [activeLeadCount, pendingEnquiryCount, recentApplications, recentLeases, openMaintenance] =
      await Promise.all([
        Application.countDocuments({
          property: { $in: assignedPropertyIds },
          status: { $in: ['submitted', 'under_review'] },
        }),
        Application.countDocuments({
          property: { $in: assignedPropertyIds },
          status: 'submitted',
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
>>>>>>> origin/feat/agent-assigned-properties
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

export default router;
