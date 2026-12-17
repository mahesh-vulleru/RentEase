import { Router, Response } from 'express';
import { authorize, AuthRequest, protect } from '../middleware/auth.js';
import { Property } from '../models/Property.js';
import { Payment } from '../models/Payment.js';
import { Lease } from '../models/Lease.js';
import multer from 'multer';
import { User } from '../models/User.js';

const router = Router();

// Keep identity documents out of the public property image directory.
const receiveDocuments = multer({
  storage: multer.memoryStorage(),
  limits: { files: 3, fileSize: 3 * 1024 * 1024, fields: 0 },
}).array('documents', 3);

function validDocument({ buffer, mimetype }: Express.Multer.File) {
  if (mimetype === 'application/pdf') return buffer.subarray(0, 5).equals(Buffer.from('%PDF-'));
  if (mimetype === 'image/jpeg') return buffer.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'));
  return mimetype === 'image/png' && buffer.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'));
}

router.post('/verification', protect, authorize('owner'), (req: AuthRequest, res) => {
  receiveDocuments(req, res, async error => {
    const files = req.files;
    if (error || !Array.isArray(files) || !files.length || !files.every(validDocument)) {
      res.status(400).json({ message: 'Submit 1–3 PDF, JPEG or PNG documents up to 3 MB each.' });
      return;
    }
    try {
      const result = await User.updateOne(
        { _id: req.user!.id, role: 'owner', isActive: true, verificationStatus: { $in: [null, 'rejected'] } },
        { $set: {
          verificationStatus: 'pending',
          verificationSubmittedAt: new Date(),
          verificationDocuments: files.map(file => ({ contentType: file.mimetype, data: file.buffer })),
        } },
        { runValidators: true }
      );
      if (!result.matchedCount) {
        res.status(409).json({ message: 'This account cannot submit another verification request.' });
        return;
      }
      res.status(201).json({ status: 'pending' });
    } catch {
      res.status(500).json({ message: 'Unable to submit verification documents.' });
    }
  });
});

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

router.get('/dashboard/income', protect, authorize('owner'), async (req: AuthRequest, res: Response) => {
  try {
    const ownerId = req.user!.id;
    const startDateStr = typeof req.query.startDate === 'string' ? req.query.startDate.trim() : '';
    const endDateStr = typeof req.query.endDate === 'string' ? req.query.endDate.trim() : '';

    const filter: Record<string, unknown> = { owner: ownerId };
    if (startDateStr || endDateStr) {
      const dateRange: Record<string, Date> = {};
      if (startDateStr) {
        const start = new Date(startDateStr);
        if (!Number.isNaN(start.getTime())) dateRange.$gte = start;
      }
      if (endDateStr) {
        const end = new Date(endDateStr);
        if (!Number.isNaN(end.getTime())) {
          end.setHours(23, 59, 59, 999);
          dateRange.$lte = end;
        }
      }
      if (Object.keys(dateRange).length > 0) {
        filter.dueDate = dateRange;
      }
    }

    const payments = await Payment.find(filter)
      .select('amount status paidDate dueDate createdAt')
      .lean();

    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);

    let totalRentReceived = 0;
    let currentMonthIncome = 0;
    let pendingRentAmount = 0;
    let overdueRentAmount = 0;
    let successfulPaymentsCount = 0;

    const seenIds = new Set<string>();
    for (const p of payments) {
      const id = String(p._id);
      if (seenIds.has(id)) continue;
      seenIds.add(id);

      const amt = Number(p.amount) || 0;
      if (p.status === 'paid') {
        totalRentReceived += amt;
        successfulPaymentsCount += 1;
        const paidAt = p.paidDate ? new Date(p.paidDate) : p.createdAt ? new Date(p.createdAt) : null;
        if (paidAt && paidAt >= monthStart && paidAt <= monthEnd) {
          currentMonthIncome += amt;
        }
      } else if (p.status === 'pending') {
        pendingRentAmount += amt;
      } else if (p.status === 'overdue') {
        overdueRentAmount += amt;
      }
    }

    res.json({
      totalRentReceived,
      currentMonthIncome,
      pendingRentAmount,
      overdueRentAmount,
      successfulPaymentsCount,
    });
  } catch (error) {
    res.status(500).json({ message: (error as Error).message });
  }
});

router.get('/properties', protect, authorize('owner'), async (req: AuthRequest, res: Response) => {
  try {
    const ownerId = req.user!.id;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 9));
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const rawSearch = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '';

    const filter: Record<string, unknown> = { owner: ownerId };
    if (status && ['available', 'rented', 'maintenance', 'pending_approval', 'archived'].includes(status)) {
      filter.status = status;
    }
    if (rawSearch) {
      const regex = new RegExp(rawSearch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { title: regex },
        { 'address.street': regex },
        { 'address.city': regex },
        { 'address.state': regex },
      ];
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

export default router;
