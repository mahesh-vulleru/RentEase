import { Router, Response } from 'express';
import mongoose from 'mongoose';
import { AuthRequest, authorize, protect } from '../middleware/auth.js';
import { Lease } from '../models/Lease.js';
import { MaintenanceRequest } from '../models/MaintenanceRequest.js';
import { Payment } from '../models/Payment.js';
import { Property } from '../models/Property.js';
import { User } from '../models/User.js';

const router = Router();

router.get('/admin/health', protect, authorize('admin'), async (_req, res) => {
  res.set('Cache-Control', 'no-store');
  const { readyState, db } = mongoose.connection;
  let connected = false;
  if (readyState === 1 && db) {
    try {
      const result = await db.command({ ping: 1 }, { timeoutMS: 2000 });
      connected = result.ok === 1;
    } catch {
      // Driver errors can include connection details. Only report the check outcome.
    }
  }

  res.json({
    status: connected ? 'healthy' : 'degraded',
    api: 'healthy',
    mongodb: connected ? 'healthy' : 'unavailable',
    uptimeSeconds: Math.floor(process.uptime()),
    checkedAt: new Date().toISOString(),
    alerts: connected ? [] : ['MongoDB did not pass the connection check.'],
  });
});

router.get('/admin/overview', protect, authorize('admin'), async (_req, res) => {
  const limit = 5;
  try {
    // Bookings and enquiries have no models yet. Applications and leases are separate records.
    const [totalUsers, totalProperties, pendingVerifications, users, properties] = await Promise.all([
      User.countDocuments(),
      Property.countDocuments(),
      Property.countDocuments({ status: 'pending_approval' }),
      User.find().select('name createdAt').sort({ createdAt: -1 }).limit(limit).lean(),
      Property.find().select('title createdAt').sort({ createdAt: -1 }).limit(limit).lean(),
    ]);

    const recentActivity = [
      ...users.map(({ _id, name, createdAt }) => ({
        id: `user-${_id}`, event: 'User registered', label: name, createdAt,
      })),
      ...properties.map(({ _id, title, createdAt }) => ({
        id: `property-${_id}`, event: 'Property added', label: title, createdAt,
      })),
    ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, limit);

    res.json({ stats: { totalUsers, totalProperties, pendingVerifications }, recentActivity });
  } catch {
    res.status(500).json({ message: 'Unable to load the admin overview.' });
  }
});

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
