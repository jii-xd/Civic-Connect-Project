import jwt from 'jsonwebtoken';
import config from '../config/index.js';
import User from '../models/User.js';

/**
 * Verify the JWT from the Authorization header and attach `req.user`.
 * Always returns 401 on failure so the frontend interceptor can react.
 */
export async function authenticate(req, res, next) {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        error: { message: 'Authentication required', code: 'AUTH_REQUIRED' },
      });
    }

    const token = header.slice(7);
    const cfg = config();
    const decoded = jwt.verify(token, cfg.jwtSecret);

    const user = await User.findById(decoded.id).populate('department');
    if (!user || !user.active) {
      return res.status(401).json({
        success: false,
        error: { message: 'Account not found or deactivated', code: 'AUTH_INVALID' },
      });
    }

    req.user = user;
    return next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        error: { message: 'Token expired', code: 'TOKEN_EXPIRED' },
      });
    }
    return res.status(401).json({
      success: false,
      error: { message: 'Invalid token', code: 'AUTH_INVALID' },
    });
  }
}

/**
 * Role-gate middleware factory. Use after `authenticate`.
 *
 * @param  {...string} roles  e.g. authorize('OFFICER', 'ADMIN')
 */
export function authorize(...roles) {
  const allowed = roles.flat();
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: { message: 'Authentication required', code: 'AUTH_REQUIRED' },
      });
    }
    if (!allowed.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: { message: 'Insufficient permissions', code: 'FORBIDDEN' },
      });
    }
    return next();
  };
}

/**
 * Generate a JWT for a user.
 */
export function signToken(user) {
  const cfg = config();
  return jwt.sign(
    { id: user._id || user.id, role: user.role },
    cfg.jwtSecret,
    { expiresIn: cfg.jwtExpiresIn },
  );
}
