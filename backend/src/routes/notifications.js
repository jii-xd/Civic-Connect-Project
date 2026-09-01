/**
 * NOTIFICATIONS routes — CONTRACT.md §4 NOTIFICATIONS section.
 */
import { Router } from 'express';
import Notification from '../models/Notification.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

/* ----------------------------------------------- GET /notifications */
router.get('/', authenticate, async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const filter = { user: req.user._id };
    if (req.query.unreadOnly === 'true') filter.read = false;

    const [items, total, unreadCount] = await Promise.all([
      Notification.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Notification.countDocuments(filter),
      Notification.countDocuments({ user: req.user._id, read: false }),
    ]);

    items.forEach((i) => { i.id = i._id; delete i.__v; });

    return res.json({
      success: true,
      data: {
        items,
        page,
        limit,
        total,
        hasMore: page * limit < total,
        unreadCount,
      },
    });
  } catch (err) {
    console.error('[notifications] List error:', err);
    return res.status(500).json({ success: false, error: { message: 'Failed', code: 'INTERNAL' } });
  }
});

/* -------------------------------------- PATCH /notifications/:id/read */
router.patch('/:id/read', authenticate, async (req, res) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      { read: true },
      { new: true },
    ).lean();

    if (!notification) {
      return res.status(404).json({ success: false, error: { message: 'Not found', code: 'NOT_FOUND' } });
    }

    notification.id = notification._id;
    delete notification.__v;

    return res.json({ success: true, data: { notification } });
  } catch (err) {
    console.error('[notifications] Mark read error:', err);
    return res.status(500).json({ success: false, error: { message: 'Failed', code: 'INTERNAL' } });
  }
});

/* --------------------------------------- PATCH /notifications/read-all */
router.patch('/read-all', authenticate, async (req, res) => {
  try {
    const result = await Notification.updateMany(
      { user: req.user._id, read: false },
      { read: true },
    );

    return res.json({ success: true, data: { updated: result.modifiedCount } });
  } catch (err) {
    console.error('[notifications] Mark all read error:', err);
    return res.status(500).json({ success: false, error: { message: 'Failed', code: 'INTERNAL' } });
  }
});

export default router;
