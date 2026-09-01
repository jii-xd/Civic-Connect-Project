/**
 * COMPLAINTS routes — CONTRACT.md §4 COMPLAINTS (citizen) section.
 */
import { Router } from 'express';
import { z } from 'zod';
import Complaint from '../models/Complaint.js';
import IdempotencyKey from '../models/IdempotencyKey.js';
import StatusHistory from '../models/StatusHistory.js';
import Upvote from '../models/Upvote.js';
import { authenticate } from '../middleware/auth.js';
import { complaintUpload, handleMulterError } from '../middleware/upload.js';
import { validate } from '../middleware/validate.js';
import { submitLimiter } from '../middleware/rateLimiter.js';
import { uploadFile } from '../services/storage.js';
import { scoreDuplicates } from '../services/duplicateScorer.js';
import { addJob } from '../queue/queueManager.js';

const router = Router();

/* -------------------------------------------------------- helper: paginate */
function paginate(query, { page = 1, limit = 20 }) {
  page = Math.max(1, Number(page) || 1);
  limit = Math.min(100, Math.max(1, Number(limit) || 20));
  return { page, limit, skip: (page - 1) * limit };
}

function paginatedResponse(items, total, page, limit) {
  return {
    items,
    page,
    limit,
    total,
    hasMore: page * limit < total,
  };
}

/* ---------------------------------------------------- POST /complaints */
router.post(
  '/',
  authenticate,
  submitLimiter,
  complaintUpload,
  handleMulterError,
  async (req, res) => {
    try {
      const { title, description, latitude, longitude, address, forceCreate } = req.body;

      if (!title || !description || !latitude || !longitude) {
        return res.status(400).json({
          success: false,
          error: { message: 'title, description, latitude, longitude are required', code: 'VALIDATION_ERROR' },
        });
      }

      // Idempotency check
      const idempotencyKey = req.headers['idempotency-key'];
      if (idempotencyKey) {
        const existing = await IdempotencyKey.findOne({ key: idempotencyKey });
        if (existing?.complaintId) {
          const complaint = await Complaint.findById(existing.complaintId);
          if (complaint) {
            return res.status(202).json({
              success: true,
              data: {
                complaintId: complaint._id,
                status: complaint.status,
                room: `complaint:${complaint._id}`,
              },
            });
          }
        }
      }

      // Upload image if present
      let imageUrl = '';
      let audioUrl = '';
      let audioBuffer = null;

      if (req.files?.image?.[0]) {
        const file = req.files.image[0];
        const result = await uploadFile(file.buffer, {
          mimetype: file.mimetype,
          originalname: file.originalname,
          subDir: 'complaints',
        });
        imageUrl = result.url;
      }

      if (req.files?.audio?.[0]) {
        const file = req.files.audio[0];
        const result = await uploadFile(file.buffer, {
          mimetype: file.mimetype,
          originalname: file.originalname,
          subDir: 'audio',
        });
        audioUrl = result.url;
        audioBuffer = Array.from(file.buffer); // pass to pipeline job
      }

      // Create complaint in PROCESSING state
      const complaint = await Complaint.create({
        title: title.trim(),
        description: description.trim(),
        location: {
          type: 'Point',
          coordinates: [parseFloat(longitude), parseFloat(latitude)],
        },
        address: address || '',
        imageUrl,
        audioUrl,
        reporter: req.user._id,
        idempotencyKey: idempotencyKey || undefined,
        forceCreate: forceCreate === 'true' || forceCreate === true,
        status: 'PROCESSING',
      });

      // Save idempotency key
      if (idempotencyKey) {
        await IdempotencyKey.create({
          key: idempotencyKey,
          complaintId: complaint._id,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24h
        });
      }

      // Queue the AI pipeline
      await addJob('process-complaint', {
        complaintId: String(complaint._id),
        userId: String(req.user._id),
        audioBuffer,
      });

      return res.status(202).json({
        success: true,
        data: {
          complaintId: complaint._id,
          status: 'PROCESSING',
          room: `complaint:${complaint._id}`,
        },
      });
    } catch (err) {
      console.error('[complaints] Create error:', err);
      return res.status(500).json({
        success: false,
        error: { message: 'Failed to create complaint', code: 'INTERNAL' },
      });
    }
  },
);

/* ----------------------------------------- POST /complaints/check-duplicate */
router.post('/check-duplicate', authenticate, async (req, res) => {
  try {
    const { title, description, latitude, longitude, category } = req.body;
    if (!title || !description || !latitude || !longitude) {
      return res.status(400).json({
        success: false,
        error: { message: 'title, description, latitude, longitude required', code: 'VALIDATION_ERROR' },
      });
    }

    const result = await scoreDuplicates({
      title,
      description,
      latitude: parseFloat(latitude),
      longitude: parseFloat(longitude),
      category,
    });

    return res.json({ success: true, data: result });
  } catch (err) {
    console.error('[complaints] Check duplicate error:', err);
    return res.status(500).json({
      success: false,
      error: { message: 'Duplicate check failed', code: 'INTERNAL' },
    });
  }
});

/* ------------------------------------------------ GET /complaints/nearby */
const nearbyQuerySchema = z.object({
  lat: z.coerce.number(),
  lng: z.coerce.number(),
  radius: z.coerce.number().default(2000),
  category: z.string().optional(),
  status: z.string().optional(),
  severity: z.string().optional(),
  days: z.coerce.number().optional(),
  page: z.coerce.number().default(1),
  limit: z.coerce.number().default(20),
});

router.get('/nearby', authenticate, validate(nearbyQuerySchema, 'query'), async (req, res) => {
  try {
    const { lat, lng, radius, category, status, severity, days, page, limit } = req.query;
    const { skip } = paginate(null, { page, limit });

    const filter = {
      status: { $nin: ['PROCESSING', 'FAILED', 'MERGED'] },
      location: {
        $nearSphere: {
          $geometry: { type: 'Point', coordinates: [lng, lat] },
          $maxDistance: radius,
        },
      },
    };
    if (category) filter['classification.category'] = category;
    if (status) filter.status = status;
    if (severity) filter['classification.severity'] = severity;
    if (days) filter.createdAt = { $gte: new Date(Date.now() - days * 86400000) };

    const countFilter = { ...filter };
    countFilter.location = {
      $geoWithin: {
        $centerSphere: [[lng, lat], radius / 6378137],
      },
    };

    const [items, total] = await Promise.all([
      Complaint.find(filter)
        .populate('reporter', 'name')
        .populate('department', 'name code')
        .skip(skip)
        .limit(limit)
        .lean(),
      Complaint.countDocuments(countFilter),
    ]);

    // Compute distances
    items.forEach((item) => {
      const coords = item.location?.coordinates;
      if (coords) {
        item.distanceMeters = Math.round(haversine(lat, lng, coords[1], coords[0]));
      }
      item.id = item._id;
      delete item.__v;
      delete item.embedding;
    });

    return res.json({ success: true, data: paginatedResponse(items, total, page, limit) });
  } catch (err) {
    console.error('[complaints] Nearby error:', err);
    return res.status(500).json({ success: false, error: { message: 'Failed', code: 'INTERNAL' } });
  }
});

/* ------------------------------------------------ GET /complaints/search */
router.get('/search', authenticate, async (req, res) => {
  try {
    const q = req.query.q || '';
    const { page, limit, skip } = paginate(null, req.query);

    if (!q.trim()) {
      return res.json({ success: true, data: paginatedResponse([], 0, page, limit) });
    }

    const filter = {
      $text: { $search: q },
      status: { $nin: ['PROCESSING', 'FAILED', 'MERGED'] },
    };

    const [items, total] = await Promise.all([
      Complaint.find(filter, { score: { $meta: 'textScore' } })
        .sort({ score: { $meta: 'textScore' } })
        .populate('reporter', 'name')
        .populate('department', 'name code')
        .skip(skip)
        .limit(limit)
        .lean(),
      Complaint.countDocuments(filter),
    ]);

    items.forEach((item) => {
      item.id = item._id;
      item.relevanceScore = item.score;
      delete item.__v;
      delete item.embedding;
      delete item.score;
    });

    return res.json({ success: true, data: paginatedResponse(items, total, page, limit) });
  } catch (err) {
    console.error('[complaints] Search error:', err);
    return res.status(500).json({ success: false, error: { message: 'Search failed', code: 'INTERNAL' } });
  }
});

/* --------------------------------------------------- GET /complaints/my */
router.get('/my', authenticate, async (req, res) => {
  try {
    const { page, limit, skip } = paginate(null, req.query);
    const filter = { reporter: req.user._id };
    if (req.query.status) filter.status = req.query.status;

    const [items, total] = await Promise.all([
      Complaint.find(filter)
        .sort({ createdAt: -1 })
        .populate('department', 'name code')
        .skip(skip)
        .limit(limit)
        .lean(),
      Complaint.countDocuments(filter),
    ]);

    items.forEach((item) => { item.id = item._id; delete item.__v; delete item.embedding; });

    return res.json({ success: true, data: paginatedResponse(items, total, page, limit) });
  } catch (err) {
    console.error('[complaints] My complaints error:', err);
    return res.status(500).json({ success: false, error: { message: 'Failed', code: 'INTERNAL' } });
  }
});

/* ------------------------------------------------- GET /complaints/:id */
router.get('/:id', authenticate, async (req, res) => {
  try {
    const complaint = await Complaint.findById(req.params.id)
      .populate('reporter', 'name email')
      .populate('department', 'name code')
      .populate('duplicateOf', 'title status')
      .lean();

    if (!complaint) {
      return res.status(404).json({
        success: false,
        error: { message: 'Complaint not found', code: 'NOT_FOUND' },
      });
    }

    complaint.id = complaint._id;
    delete complaint.__v;
    delete complaint.embedding;

    const [statusHistory, hasUpvoted, commentCount] = await Promise.all([
      StatusHistory.find({ complaint: complaint._id })
        .sort({ createdAt: 1 })
        .populate('changedBy', 'name role')
        .lean(),
      Upvote.exists({ complaint: complaint._id, user: req.user._id }),
      Complaint.findById(complaint._id).select('commentCount').lean().then((c) => c?.commentCount || 0),
    ]);

    return res.json({
      success: true,
      data: {
        complaint,
        statusHistory: statusHistory.map((s) => ({ ...s, id: s._id })),
        hasUpvoted: Boolean(hasUpvoted),
        commentCount,
      },
    });
  } catch (err) {
    console.error('[complaints] Get error:', err);
    return res.status(500).json({ success: false, error: { message: 'Failed', code: 'INTERNAL' } });
  }
});

/* ------------------------------------------- GET /complaints/:id/status */
router.get('/:id/status', authenticate, async (req, res) => {
  try {
    const complaint = await Complaint.findById(req.params.id).select('status classification.state').lean();
    if (!complaint) {
      return res.status(404).json({ success: false, error: { message: 'Not found', code: 'NOT_FOUND' } });
    }
    return res.json({
      success: true,
      data: {
        status: complaint.status,
        processing: complaint.status === 'PROCESSING',
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: { message: 'Failed', code: 'INTERNAL' } });
  }
});

/* ---------------------------------------------------------------- haversine */
function haversine(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export default router;
