import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { auth, db } from '../config/firebase';

export type NormalizedRole = 'farmer' | 'agri_officer' | 'admin';

export const normalizeRole = (rawRole?: unknown): NormalizedRole => {
  if (typeof rawRole !== 'string') return 'farmer';
  const cleaned = rawRole.trim().toLowerCase();
  if (cleaned === 'admin') return 'admin';
  if (cleaned === 'agri_officer' || cleaned === 'expert') return 'agri_officer';
  return 'farmer';
};

export interface AuthenticatedRequest extends Request {
  user?: {
    uid: string;
    email?: string;
    role?: string;
    rawRole?: string;
  };
}

const resolveUserRole = async (req: AuthenticatedRequest): Promise<NormalizedRole> => {
  if (req.user?.role) return normalizeRole(req.user.role);
  if (!req.user?.uid) return 'farmer';
  try {
    const snap = await db.collection('users').doc(req.user.uid).get();
    const rawRole = snap.exists ? snap.data()?.role : null;
    if (req.user) {
      req.user.rawRole = typeof rawRole === 'string' ? rawRole : 'farmer';
    }
    return normalizeRole(rawRole);
  } catch {
    return 'farmer';
  }
};

/**
 * Verifies the Firebase ID token from Authorization: Bearer <token>.
 * Rejects unauthenticated or invalid requests with HTTP 401.
 */
export const verifyFirebaseAuth = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Missing Bearer token.' });
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Empty token.' });
  }

  try {
    const decoded = await auth.verifyIdToken(token);
    req.user = {
      uid: decoded.uid,
      email: decoded.email,
      role: typeof decoded.role === 'string' ? decoded.role : undefined,
    };
    return next();
  } catch (err: any) {
    console.warn('Firebase token verification failed:', err?.code || err?.message || 'unknown');
    return res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
};

/**
 * Restricts an authenticated route to users with one of the allowed roles.
 */
export const requireRoles = (allowedRoles: string[]) => {
  const normalizedAllowed = new Set(allowedRoles.map((r) => normalizeRole(r)));
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user?.uid) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const role = await resolveUserRole(req);
    req.user.role = role;
    if (!normalizedAllowed.has(role)) {
      return res.status(403).json({ error: 'Forbidden: insufficient role permissions.' });
    }
    return next();
  };
};

/**
 * Authorizes scheduled worker invocations ONLY via timing-safe CRON_SECRET
 * or an authenticated Firebase admin user (never ordinary farmers).
 */
export const verifyCronOrAdmin = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  const cronSecret = process.env.CRON_SECRET;
  const providedSecret = req.headers['x-cron-secret'];

  if (typeof providedSecret === 'string' && providedSecret.length > 0) {
    if (!cronSecret) {
      return res.status(401).json({ error: 'Scheduler secret is not configured.' });
    }
    const providedBuf = Buffer.from(providedSecret, 'utf8');
    const expectedBuf = Buffer.from(cronSecret, 'utf8');
    if (providedBuf.length === expectedBuf.length && crypto.timingSafeEqual(providedBuf, expectedBuf)) {
      return next();
    }
    return res.status(403).json({ error: 'Invalid scheduler secret.' });
  }

  // Fallback only for authenticated admin users
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Scheduler authentication required.' });
  }

  try {
    const decoded = await auth.verifyIdToken(header.slice('Bearer '.length).trim());
    req.user = {
      uid: decoded.uid,
      email: decoded.email,
      role: typeof decoded.role === 'string' ? decoded.role : undefined,
    };
    const role = await resolveUserRole(req);
    req.user.role = role;
    if (role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden: admin role required to trigger scheduler.' });
    }
    return next();
  } catch (err: any) {
    console.warn('Firebase token verification failed:', err?.code || err?.message || 'unknown');
    return res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
};

/**
 * Simple in-memory sliding-window rate limiter per IP/user key and bucket prefix.
 */
export const createRateLimiter = (
  windowMs: number,
  maxRequests: number,
  bucketPrefix = 'default'
) => {
  const hits = new Map<string, number[]>();

  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const actor = req.user?.uid || req.ip || 'unknown';
    const key = `${bucketPrefix}:${actor}`;
    const now = Date.now();
    const recent = (hits.get(key) || []).filter((ts) => now - ts < windowMs);

    if (recent.length >= maxRequests) {
      return res.status(429).json({
        error: 'Too many requests. Please wait a moment and try again.',
      });
    }

    recent.push(now);
    hits.set(key, recent);
    return next();
  };
};
