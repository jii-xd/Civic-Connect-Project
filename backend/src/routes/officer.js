/**
 * OFFICER routes — CONTRACT.md §4 OFFICER section.
 * Scoped to the officer's department.
 */
import { Router } from 'express';
import Complaint from '../models/Complaint.js';
import StatusHistory from '../models/StatusHistory.js';
import Notification from '../models/Notification.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { statusImageUpload, handleMulterError } from '../middleware/upload.js';
import { uploadFile } from '../services/storage.js';

const router = Router();

const ALLOWED_TRANSITIONS = {
  SUBMITTED: ['ACKNOWLEDGED', 'CLOSED'],
  ACKNOWLEDGED: ['IN_PROGRESS', 'CLOSED'],
  IN_PROGRESS: ['RESOLVED', 'CLOSED'],
  RESOLVED: ['CLOSED', 'IN_PROGRESS'],
};

/* ----------------------------------------------- GET /officer/dashboard */
router.get('/dashboard', authenticate, authorize('OFFICER', 'ADMIN'), async (req, res) => {
  try {
    const deptFilter = req.user.role === 'OFFICER'
      ? { department: req.user.department?._id || req.user.department }
      : {};

    const baseFilter = { ...deptFilter, status: { $nin: ['PROCESSING', 'FAILED', 'MERGED'] } };

    const [total, byStatus, highPriority, recent] = await Promise.all([
      Complaint.countDocuments(baseFilter),
      Complaint.aggregate([
        { $match: baseFilter },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Complaint.countDocuments({
        ...baseFilter,
        'classification.severity': { $in: ['HIGH', 'CRITICAL'] },
        status: { $nin: ['RESOLVED', 'CLOSED'] },
      }),
      Complaint.find(baseFilter)
        .sort({ createdAt: -1 })
        .limit(10)
        .populate('reporter', 'name')
        .lean(),
    ]);

    const statusCounts = {};
    byStatus.forEach((s) => { statusCounts[s._id] = s.count; });

    recent.forEach((r) => { r.id = r._id; delete r.__v; delete r.embedding; });

    return res.json({
      success: true,
      data: {
        counts: {
          total,
          new: statusCounts.SUBMITTED || 0,
          acknowledged: statusCounts.ACKNOWLEDGED || 0,
          inProgress: statusCounts.IN_PROGRESS || 0,
          resolved: statusCounts.RESOLVED || 0,
          closed: statusCounts.CLOSED || 0,
          highPriority,
        },
        recent,
      },
    });
  } catch (err) {
    console.error('[officer] Dashboard error:', err);
    return res.status(500).json({ success: false, error: { message: 'Failed', code: 'INTERNAL' } });
  }
});

/* ----------------------------------------- GET /officer/complaints */
router.get('/complaints', authenticate, authorize('OFFICER', 'ADMIN'), async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const filter = { status: { $nin: ['PROCESSING', 'FAILED', 'MERGED'] } };
    if (req.user.role === 'OFFICER') {
      filter.department = req.user.department?._id || req.user.department;
    }
    if (req.query.status) filter.status = req.query.status;
    if (req.query.severity) filter['classification.severity'] = req.query.severity;
    if (req.query.category) filter['classification.category'] = req.query.category;

    const sortField = req.query.sort || '-createdAt';
    const sortObj = {};
    if (sortField.startsWith('-')) sortObj[sortField.slice(1)] = -1;
    else sortObj[sortField] = 1;

    const [items, total] = await Promise.all([
      Complaint.find(filter)
        .sort(sortObj)
        .populate('reporter', 'name')
        .populate('department', 'name code')
        .skip(skip)
        .limit(limit)
        .lean(),
      Complaint.countDocuments(filter),
    ]);

    items.forEach((i) => { i.id = i._id; delete i.__v; delete i.embedding; });

    return res.json({
      success: true,
      data: { items, page, limit, total, hasMore: page * limit < total },
    });
  } catch (err) {
    console.error('[officer] List error:', err);
    return res.status(500).json({ success: false, error: { message: 'Failed', code: 'INTERNAL' } });
  }
});

/* -------------------------------------- GET /officer/complaints/:id */
router.get('/complaints/:id', authenticate, authorize('OFFICER', 'ADMIN'), async (req, res) => {
  try {
    const complaint = await Complaint.findById(req.params.id)
      .populate('reporter', 'name email')
      .populate('department', 'name code')
      .populate('duplicateOf', 'title status')
      .lean();

    if (!complaint) {
      return res.status(404).json({ success: false, error: { message: 'Not found', code: 'NOT_FOUND' } });
    }

    complaint.id = complaint._id;
    delete complaint.__v;
    delete complaint.embedding;

    const statusHistory = await StatusHistory.find({ complaint: complaint._id })
      .sort({ createdAt: 1 })
      .populate('changedBy', 'name role')
      .lean();

    const duplicates = complaint.duplicateOf ? [complaint.duplicateOf] : [];

    return res.json({
      success: true,
      data: {
        ...complaint,
        statusHistory: statusHistory.map((s) => ({ ...s, id: s._id })),
        duplicates,
      },
    });
  } catch (err) {
    console.error('[officer] Get complaint error:', err);
    return res.status(500).json({ success: false, error: { message: 'Failed', code: 'INTERNAL' } });
  }
});

/* ----------------------------- PATCH /officer/complaints/:id/status */
router.patch(
  '/complaints/:id/status',
  authenticate,
  authorize('OFFICER', 'ADMIN'),
  statusImageUpload,
  handleMulterError,
  async (req, res) => {
    try {
      const complaint = await Complaint.findById(req.params.id)
        .populate('department', 'name code');
      if (!complaint) {
        return res.status(404).json({ success: false, error: { message: 'Not found', code: 'NOT_FOUND' } });
      }

      const { status, remark } = req.body;
      if (!status) {
        return res.status(400).json({
          success: false,
          error: { message: 'status is required', code: 'VALIDATION_ERROR' },
        });
      }

      // Validate transition
      const allowed = ALLOWED_TRANSITIONS[complaint.status];
      if (!allowed || !allowed.includes(status)) {
        return res.status(400).json({
          success: false,
          error: {
            message: `Cannot transition from ${complaint.status} to ${status}`,
            code: 'INVALID_TRANSITION',
          },
        });
      }

      // Upload resolution image if provided
      let imageUrl = '';
      if (req.files?.image?.[0]) {
        const file = req.files.image[0];
        const result = await uploadFile(file.buffer, {
          mimetype: file.mimetype,
          originalname: file.originalname,
          subDir: 'resolutions',
        });
        imageUrl = result.url;
        if (!complaint.resolutionImages) complaint.resolutionImages = [];
        complaint.resolutionImages.push(imageUrl);
      }

      const oldStatus = complaint.status;
      complaint.status = status;
      if (status === 'RESOLVED') complaint.resolvedAt = new Date();
      await complaint.save();

      // Status history
      const history = await StatusHistory.create({
        complaint: complaint._id,
        fromStatus: oldStatus,
        toStatus: status,
        changedBy: req.user._id,
        remark: remark || '',
        imageUrl,
      });

      // Emit socket events
      const io = req.app.get('io');
      const changePayload = {
        complaintId: String(complaint._id),
        oldStatus,
        newStatus: status,
        changedBy: { id: String(req.user._id), name: req.user.name, role: req.user.role },
        remark: remark || '',
        imageUrl,
        at: new Date().toISOString(),
      };
      if (io) {
        io.to(`complaint:${complaint._id}`).emit('complaint:statusChanged', changePayload);
        if (status === 'RESOLVED') {
          io.to(`complaint:${complaint._id}`).emit('complaint:resolved', {
            complaintId: String(complaint._id),
            resolvedAt: complaint.resolvedAt,
          });
        }
      }

      // Notify reporter
      const notification = await Notification.create({
        user: complaint.reporter,
        type: 'complaint:statusChanged',
        title: `Report ${status.toLowerCase().replace('_', ' ')}`,
        body: `Your report "${complaint.title}" was ${status.toLowerCase().replace('_', ' ')} by ${req.user.name}`,
        complaint: complaint._id,
      });
      if (io) {
        const unreadCount = await Notification.countDocuments({ user: complaint.reporter, read: false });
        io.to(`user:${complaint.reporter}`).emit('notification:new', {
          notification: notification.toJSON(),
          unreadCount,
        });
      }

      // Get full status history for response
      const statusHistory = await StatusHistory.find({ complaint: complaint._id })
        .sort({ createdAt: 1 })
        .populate('changedBy', 'name role')
        .lean();

      return res.json({
        success: true,
        data: {
          complaint: complaint.toJSON(),
          statusHistory: statusHistory.map((s) => ({ ...s, id: s._id })),
        },
      });
    } catch (err) {
      console.error('[officer] Update status error:', err);
      return res.status(500).json({ success: false, error: { message: 'Failed', code: 'INTERNAL' } });
    }
  },
);

export default router;
