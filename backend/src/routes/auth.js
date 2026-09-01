/**
 * AUTH routes — CONTRACT.md §4 AUTH section.
 *
 * POST /api/auth/register  → 201 { token, user }
 * POST /api/auth/login     → 200 { token, user }
 * GET  /api/auth/me         → 200 { user }
 */
import { Router } from 'express';
import { z } from 'zod';
import User from '../models/User.js';
import { authenticate, signToken } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const registerSchema = z.object({
  name: z.string().min(1).max(120),
  email: z.string().email().max(255),
  password: z.string().min(6).max(128),
  phone: z.string().max(20).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

/* ------------------------------------------------------------ register */
router.post('/register', validate(registerSchema), async (req, res) => {
  try {
    const { name, email, password, phone } = req.body;

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(409).json({
        success: false,
        error: { message: 'Email already registered', code: 'DUPLICATE_EMAIL' },
      });
    }

    const user = await User.create({ name, email, password, phone: phone || '' });
    const token = signToken(user);

    return res.status(201).json({
      success: true,
      data: { token, user: user.toJSON() },
    });
  } catch (err) {
    console.error('[auth] Register error:', err);
    return res.status(500).json({
      success: false,
      error: { message: 'Registration failed', code: 'INTERNAL' },
    });
  }
});

/* --------------------------------------------------------------- login */
router.post('/login', validate(loginSchema), async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email }).select('+password').populate('department');
    if (!user || !user.active) {
      return res.status(401).json({
        success: false,
        error: { message: 'Invalid email or password', code: 'AUTH_INVALID' },
      });
    }

    const valid = await user.comparePassword(password);
    if (!valid) {
      return res.status(401).json({
        success: false,
        error: { message: 'Invalid email or password', code: 'AUTH_INVALID' },
      });
    }

    const token = signToken(user);
    return res.json({
      success: true,
      data: { token, user: user.toJSON() },
    });
  } catch (err) {
    console.error('[auth] Login error:', err);
    return res.status(500).json({
      success: false,
      error: { message: 'Login failed', code: 'INTERNAL' },
    });
  }
});

/* ------------------------------------------------------------------ me */
router.get('/me', authenticate, async (req, res) => {
  return res.json({ success: true, data: { user: req.user.toJSON() } });
});

export default router;
