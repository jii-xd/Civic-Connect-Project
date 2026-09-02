/**
 * COMMUNITY routes — CONTRACT.md §4 COMMUNITY section.
 * Upvotes and comments on complaints.
 */
import { Router } from 'express';
import { z } from 'zod';
import Complaint from '../models/Complaint.js';
import Upvote from '../models/Upvote.js';
import Comment from '../models/Comment.js';
import Notification from '../models/Notification.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();

/* ------------------------------------------ POST /complaints/:id/upvote */
router.post('/:id/upvote', authenticate, async (req, res) => {
  try {
    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) {
      return res.status(404).json({ success: false, error: { message: 'Not found', code: 'NOT_FOUND' } });
    }

    // Upsert — if already upvoted, do nothing.
    try {
      await Upvote.create({ complaint: complaint._id, user: req.user._id });
    } catch (err) {
      if (err.code !== 11000) throw err; // Ignore duplicate key
    }

    const supportCount = await Upvote.countDocuments({ complaint: complaint._id });
    await Complaint.updateOne({ _id: complaint._id }, { $set: { supportCount } });

    // Emit to room
    const io = req.app.get('io');
    if (io) {
      io.to(`complaint:${complaint._id}`).emit('complaint:supported', {
        complaintId: String(complaint._id),
        supportCount,
        delta: 1,
      });
    }

    return res.json({ success: true, data: { supportCount, hasUpvoted: true } });
  } catch (err) {
    console.error('[community] Upvote error:', err);
    return res.status(500).json({ success: false, error: { message: 'Failed', code: 'INTERNAL' } });
  }
});

/* --------------------------------------- DELETE /complaints/:id/upvote */
router.delete('/:id/upvote', authenticate, async (req, res) => {
  try {
    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) {
      return res.status(404).json({ success: false, error: { message: 'Not found', code: 'NOT_FOUND' } });
    }

    await Upvote.deleteOne({ complaint: complaint._id, user: req.user._id });

    const supportCount = await Upvote.countDocuments({ complaint: complaint._id });
    await Complaint.updateOne({ _id: complaint._id }, { $set: { supportCount } });

    const io = req.app.get('io');
    if (io) {
      io.to(`complaint:${complaint._id}`).emit('complaint:supported', {
        complaintId: String(complaint._id),
        supportCount,
        delta: -1,
      });
    }

    return res.json({ success: true, data: { supportCount, hasUpvoted: false } });
  } catch (err) {
    console.error('[community] Remove upvote error:', err);
    return res.status(500).json({ success: false, error: { message: 'Failed', code: 'INTERNAL' } });
  }
});

/* -------------------------------------- GET /complaints/:id/comments */
router.get('/:id/comments', authenticate, async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const filter = { complaint: req.params.id };
    const [items, total] = await Promise.all([
      Comment.find(filter)
        .sort({ createdAt: -1 })
        .populate('user', 'name role')
        .skip(skip)
        .limit(limit)
        .lean(),
      Comment.countDocuments(filter),
    ]);

    items.forEach((i) => { i.id = i._id; delete i.__v; });

    return res.json({
      success: true,
      data: { items, page, limit, total, hasMore: page * limit < total },
    });
  } catch (err) {
    console.error('[community] List comments error:', err);
    return res.status(500).json({ success: false, error: { message: 'Failed', code: 'INTERNAL' } });
  }
});

/* ------------------------------------- POST /complaints/:id/comments */
const commentSchema = z.object({ text: z.string().min(1).max(2000) });

router.post('/:id/comments', authenticate, validate(commentSchema), async (req, res) => {
  try {
    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) {
      return res.status(404).json({ success: false, error: { message: 'Not found', code: 'NOT_FOUND' } });
    }

    const comment = await Comment.create({
      complaint: complaint._id,
      user: req.user._id,
      text: req.body.text.trim(),
    });

    await Complaint.updateOne(
      { _id: complaint._id },
      { $inc: { commentCount: 1 } }
    );

    const populated = await Comment.findById(comment._id).populate('user', 'name role').lean();
    populated.id = populated._id;
    delete populated.__v;

    // Emit to room
    const io = req.app.get('io');
    if (io) {
      io.to(`complaint:${complaint._id}`).emit('comment:new', {
        complaintId: String(complaint._id),
        comment: populated,
      });
    }

    // Notify reporter if commenter is different
    if (String(complaint.reporter) !== String(req.user._id)) {
      const notification = await Notification.create({
        user: complaint.reporter,
        type: 'comment:new',
        title: 'New comment on your report',
        body: `${req.user.name} commented on "${complaint.title}"`,
        complaint: complaint._id,
      });
      const unreadCount = await Notification.countDocuments({ user: complaint.reporter, read: false });
      if (io) {
        io.to(`user:${complaint.reporter}`).emit('notification:new', {
          notification: notification.toJSON(),
          unreadCount,
        });
      }
    }

    return res.status(201).json({ success: true, data: { comment: populated } });
  } catch (err) {
    console.error('[community] Post comment error:', err);
    return res.status(500).json({ success: false, error: { message: 'Failed', code: 'INTERNAL' } });
  }
});

export default router;
