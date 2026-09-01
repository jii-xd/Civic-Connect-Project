/**
 * DEPARTMENTS routes — CONTRACT.md §4 DEPARTMENTS (public, authed).
 */
import { Router } from 'express';
import Department from '../models/Department.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

/* ----------------------------------------------- GET /departments */
router.get('/', authenticate, async (_req, res) => {
  try {
    const items = await Department.find({ active: true }).sort({ name: 1 }).lean();
    items.forEach((i) => { i.id = i._id; delete i.__v; });
    return res.json({ success: true, data: { items } });
  } catch (err) {
    console.error('[departments] List error:', err);
    return res.status(500).json({ success: false, error: { message: 'Failed', code: 'INTERNAL' } });
  }
});

/* ------------------------------------------- GET /departments/:id */
router.get('/:id', authenticate, async (req, res) => {
  try {
    const department = await Department.findById(req.params.id).lean();
    if (!department) {
      return res.status(404).json({ success: false, error: { message: 'Not found', code: 'NOT_FOUND' } });
    }
    department.id = department._id;
    delete department.__v;
    return res.json({ success: true, data: { department } });
  } catch (err) {
    return res.status(500).json({ success: false, error: { message: 'Failed', code: 'INTERNAL' } });
  }
});

export default router;
