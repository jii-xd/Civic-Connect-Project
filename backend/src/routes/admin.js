/**
 * ADMIN routes — CONTRACT.md §4 ADMIN section.
 */
import { Router } from 'express';
import mongoose from 'mongoose';
import Complaint from '../models/Complaint.js';
import User from '../models/User.js';
import Department from '../models/Department.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { addJob } from '../queue/queueManager.js';

const router = Router();

/* ----------------------------------------------- GET /admin/dashboard */
router.get('/dashboard', authenticate, authorize('ADMIN'), async (req, res) => {
  try {
    const baseFilter = { status: { $nin: ['PROCESSING', 'FAILED'] } };

    const [
      totals,
      byDepartment,
      byCategory,
      byStatus,
      overTime,
      resolutionStats,
      duplicateStats,
    ] = await Promise.all([
      Complaint.countDocuments(baseFilter),
      Complaint.aggregate([
        { $match: baseFilter },
        { $group: { _id: '$department', count: { $sum: 1 } } },
        {
          $lookup: {
            from: 'departments', localField: '_id',
            foreignField: '_id', as: 'dept',
          },
        },
        { $unwind: { path: '$dept', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            department: { $ifNull: ['$dept.name', 'Unassigned'] },
            code: { $ifNull: ['$dept.code', 'NONE'] },
            count: 1,
          },
        },
        { $sort: { count: -1 } },
      ]),
      Complaint.aggregate([
        { $match: baseFilter },
        { $group: { _id: '$classification.category', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      Complaint.aggregate([
        { $match: baseFilter },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Complaint.aggregate([
        { $match: { ...baseFilter, createdAt: { $gte: new Date(Date.now() - 30 * 86400000) } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Complaint.aggregate([
        { $match: { status: 'RESOLVED', resolvedAt: { $ne: null } } },
        {
          $project: {
            hours: {
              $divide: [{ $subtract: ['$resolvedAt', '$createdAt'] }, 3600000],
            },
          },
        },
        {
          $group: {
            _id: null,
            avg: { $avg: '$hours' },
            count: { $sum: 1 },
            total: { $sum: 1 },
          },
        },
      ]),
      Complaint.aggregate([
        { $match: { duplicateBand: { $ne: null } } },
        { $group: { _id: '$duplicateBand', count: { $sum: 1 } } },
      ]),
    ]);

    const resolvedCount = byStatus.find((s) => s._id === 'RESOLVED')?.count || 0;
    const closedCount = byStatus.find((s) => s._id === 'CLOSED')?.count || 0;
    const resolutionRate = totals > 0 ? (resolvedCount + closedCount) / totals : 0;
    const avgResolutionHours = resolutionStats[0]?.avg || 0;

    return res.json({
      success: true,
      data: {
        totals,
        byDepartment: byDepartment.map((d) => ({
          department: d.department,
          code: d.code,
          count: d.count,
        })),
        byCategory: byCategory.map((c) => ({ category: c._id || 'OTHER', count: c.count })),
        byStatus: byStatus.map((s) => ({ status: s._id, count: s.count })),
        overTime: overTime.map((d) => ({ date: d._id, count: d.count })),
        resolutionRate: Math.round(resolutionRate * 1000) / 1000,
        avgResolutionHours: Math.round(avgResolutionHours * 10) / 10,
        duplicateStats: duplicateStats.reduce(
          (acc, d) => { acc[d._id] = d.count; return acc; },
          {},
        ),
      },
    });
  } catch (err) {
    console.error('[admin] Dashboard error:', err);
    return res.status(500).json({ success: false, error: { message: 'Failed', code: 'INTERNAL' } });
  }
});

/* ----------------------------------------- GET /admin/complaints */
router.get('/complaints', authenticate, authorize('ADMIN'), async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.severity) filter['classification.severity'] = req.query.severity;
    if (req.query.category) filter['classification.category'] = req.query.category;
    if (req.query.departmentId) {
      filter.department = new mongoose.Types.ObjectId(req.query.departmentId);
    }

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
    console.error('[admin] List complaints error:', err);
    return res.status(500).json({ success: false, error: { message: 'Failed', code: 'INTERNAL' } });
  }
});

/* --------------------------------------------- GET /admin/users */
router.get('/users', authenticate, authorize('ADMIN'), async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const filter = {};
    if (req.query.role) filter.role = req.query.role;

    const [items, total] = await Promise.all([
      User.find(filter)
        .sort({ createdAt: -1 })
        .populate('department', 'name code')
        .skip(skip)
        .limit(limit)
        .lean(),
      User.countDocuments(filter),
    ]);

    items.forEach((i) => { i.id = i._id; delete i.__v; delete i.password; });

    return res.json({
      success: true,
      data: { items, page, limit, total, hasMore: page * limit < total },
    });
  } catch (err) {
    console.error('[admin] List users error:', err);
    return res.status(500).json({ success: false, error: { message: 'Failed', code: 'INTERNAL' } });
  }
});

/* ---------------------------------------- PATCH /admin/users/:id */
router.patch('/users/:id', authenticate, authorize('ADMIN'), async (req, res) => {
  try {
    const update = {};
    if (req.body.role !== undefined) update.role = req.body.role;
    if (req.body.departmentId !== undefined) update.department = req.body.departmentId || null;
    if (req.body.active !== undefined) update.active = req.body.active;

    const user = await User.findByIdAndUpdate(req.params.id, update, { new: true })
      .populate('department', 'name code')
      .lean();

    if (!user) {
      return res.status(404).json({ success: false, error: { message: 'User not found', code: 'NOT_FOUND' } });
    }

    user.id = user._id;
    delete user.__v;
    delete user.password;

    return res.json({ success: true, data: { user } });
  } catch (err) {
    console.error('[admin] Update user error:', err);
    return res.status(500).json({ success: false, error: { message: 'Failed', code: 'INTERNAL' } });
  }
});

/* ---------------------------------------- GET /admin/departments */
router.get('/departments', authenticate, authorize('ADMIN'), async (req, res) => {
  try {
    const items = await Department.find().sort({ code: 1 }).lean();
    items.forEach((i) => { i.id = i._id; delete i.__v; });
    return res.json({ success: true, data: { items } });
  } catch (err) {
    return res.status(500).json({ success: false, error: { message: 'Failed', code: 'INTERNAL' } });
  }
});

/* --------------------------------------- POST /admin/departments */
router.post('/departments', authenticate, authorize('ADMIN'), async (req, res) => {
  try {
    const { name, code, supportedCategories, ...rest } = req.body;
    if (!name || !code) {
      return res.status(400).json({ success: false, error: { message: 'name and code required', code: 'VALIDATION_ERROR' } });
    }
    const dept = await Department.create({ name, code, supportedCategories: supportedCategories || [], ...rest });
    return res.status(201).json({ success: true, data: { department: dept.toJSON() } });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ success: false, error: { message: 'Department code already exists', code: 'DUPLICATE' } });
    }
    return res.status(500).json({ success: false, error: { message: 'Failed', code: 'INTERNAL' } });
  }
});

/* ------------------------------------ PATCH /admin/departments/:id */
router.patch('/departments/:id', authenticate, authorize('ADMIN'), async (req, res) => {
  try {
    const dept = await Department.findByIdAndUpdate(req.params.id, req.body, { new: true }).lean();
    if (!dept) {
      return res.status(404).json({ success: false, error: { message: 'Not found', code: 'NOT_FOUND' } });
    }
    dept.id = dept._id;
    delete dept.__v;
    return res.json({ success: true, data: { department: dept } });
  } catch (err) {
    return res.status(500).json({ success: false, error: { message: 'Failed', code: 'INTERNAL' } });
  }
});

/* ---------------------- PATCH /admin/complaints/:id/department */
router.patch('/complaints/:id/department', authenticate, authorize('ADMIN'), async (req, res) => {
  try {
    const { departmentId, reason } = req.body;
    if (!departmentId) {
      return res.status(400).json({ success: false, error: { message: 'departmentId required', code: 'VALIDATION_ERROR' } });
    }

    const complaint = await Complaint.findByIdAndUpdate(
      req.params.id,
      {
        department: departmentId,
        'routing.department': departmentId,
        'routing.reason': reason || 'Reassigned by admin',
        'routing.rule': 'admin-override',
      },
      { new: true },
    )
      .populate('department', 'name code')
      .lean();

    if (!complaint) {
      return res.status(404).json({ success: false, error: { message: 'Not found', code: 'NOT_FOUND' } });
    }

    complaint.id = complaint._id;
    delete complaint.__v;
    delete complaint.embedding;

    return res.json({ success: true, data: { complaint } });
  } catch (err) {
    return res.status(500).json({ success: false, error: { message: 'Failed', code: 'INTERNAL' } });
  }
});

/* ---------------------- POST /admin/complaints/:id/reprocess */
router.post('/complaints/:id/reprocess', authenticate, authorize('ADMIN'), async (req, res) => {
  try {
    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) {
      return res.status(404).json({ success: false, error: { message: 'Not found', code: 'NOT_FOUND' } });
    }

    complaint.status = 'PROCESSING';
    complaint.classification = { state: 'PENDING' };
    await complaint.save();

    await addJob('process-complaint', {
      complaintId: String(complaint._id),
      userId: String(complaint.reporter),
    });

    return res.status(202).json({
      success: true,
      data: { complaintId: complaint._id },
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: { message: 'Failed', code: 'INTERNAL' } });
  }
});

export default router;
