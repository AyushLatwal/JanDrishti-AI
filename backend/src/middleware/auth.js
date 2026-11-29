import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { AppError, asyncHandler } from '../utils/errors.js';

export const authenticate = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    if (env.DISABLE_AUTH) {
      let defaultUser = await User.findOne({ email: 'nodal@jandrishti.gov.in' }).select('-passwordHash');
      if (!defaultUser) {
        const passwordHash = await User.hashPassword('SystemDefault@2026');
        defaultUser = await User.create({
          name: 'Nodal Officer',
          email: 'nodal@jandrishti.gov.in',
          passwordHash,
          role: 'nodal_officer',
          department: 'Central Monitoring Cell',
        });
      }
      req.user = defaultUser;
      return next();
    }
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const token = authHeader.slice(7);
  let payload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET);
  } catch {
    throw new AppError('Invalid or expired token', 401, 'INVALID_TOKEN');
  }

  const user = await User.findById(payload.sub).select('-passwordHash');
  if (!user || !user.isActive) {
    throw new AppError('User account not found or inactive', 401, 'USER_INACTIVE');
  }

  req.user = user;
  next();
});

export const authorize = (...roles) => (req, _res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return next(new AppError('Insufficient permissions for this action', 403, 'FORBIDDEN'));
  }
  return next();
};

