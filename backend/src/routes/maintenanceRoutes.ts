import { NextFunction, Router, Response } from 'express';
import { AuthRequest, protect } from '../middleware/auth.js';
import { MaintenanceRequest } from '../models/MaintenanceRequest.js';
import { isNonEmptyString, isValidObjectId, validateObjectIdParam } from '../utils/validation.js';

const router = Router();

const ALLOWED_PRIORITIES = new Set(['low', 'medium', 'high', 'urgent']);
const ALLOWED_STATUSES = new Set(['open', 'in_progress', 'resolved', 'closed']);

router.get('/', protect, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.user?.role === 'tenant') filter.tenant = req.user.id;
    if (req.user?.role === 'agent') filter.assignedAgent = req.user.id;

    const requests = await MaintenanceRequest.find(filter)
      .populate('property', 'title address')
      .populate('tenant', 'name email')
      .sort({ createdAt: -1 });

    res.json({ requests });
  } catch (error) {
    next(error);
  }
});

router.post('/', protect, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { property, title, description, priority } = req.body ?? {};
    if (!isValidObjectId(property)) {
      res.status(400).json({ message: 'Valid property ID is required' });
      return;
    }
    if (!isNonEmptyString(title) || !isNonEmptyString(description)) {
      res.status(400).json({ message: 'title and description are required' });
      return;
    }
    if (priority !== undefined && !ALLOWED_PRIORITIES.has(String(priority))) {
      res.status(400).json({ message: 'Invalid priority value' });
      return;
    }

    const request = await MaintenanceRequest.create({
      property,
      title: title.trim(),
      description: description.trim(),
      ...(priority ? { priority } : {}),
      tenant: req.user?.id,
    });
    res.status(201).json({ request });
  } catch (error) {
    next(error);
  }
});

router.patch('/:id', protect, validateObjectIdParam('id'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { status, priority, assignedAgent, resolutionNotes } = req.body ?? {};
    const updates: Record<string, unknown> = {};

    if (status !== undefined) {
      if (!ALLOWED_STATUSES.has(String(status))) {
        res.status(400).json({ message: 'Invalid status value' });
        return;
      }
      updates.status = status;
    }
    if (priority !== undefined) {
      if (!ALLOWED_PRIORITIES.has(String(priority))) {
        res.status(400).json({ message: 'Invalid priority value' });
        return;
      }
      updates.priority = priority;
    }
    if (assignedAgent !== undefined) {
      if (!isValidObjectId(assignedAgent)) {
        res.status(400).json({ message: 'Invalid assignedAgent ID' });
        return;
      }
      updates.assignedAgent = assignedAgent;
    }
    if (typeof resolutionNotes === 'string') {
      updates.resolutionNotes = resolutionNotes.trim();
    }

    const request = await MaintenanceRequest.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });
    if (!request) {
      res.status(404).json({ message: 'Maintenance request not found' });
      return;
    }
    res.json({ request });
  } catch (error) {
    next(error);
  }
});

export default router;
