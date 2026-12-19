import { Response } from 'express';
import { db } from '../config/firebase';
import { AuthenticatedRequest, normalizeRole } from '../middleware/auth';
import { writeAuditLog } from '../services/auditLogService';

/**
 * GET /api/admin/audit-logs
 * Admin-only paginated & filtered access to server-side audit logs.
 */
export const getAuditLogs = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const rawLimit = req.query.limit !== undefined ? Number(req.query.limit) : 25;
    const rawOffset = req.query.offset !== undefined ? Number(req.query.offset) : 0;

    if (!Number.isInteger(rawLimit) || rawLimit < 1 || rawLimit > 100) {
      return res.status(400).json({ error: 'limit must be an integer between 1 and 100.' });
    }
    if (!Number.isInteger(rawOffset) || rawOffset < 0) {
      return res.status(400).json({ error: 'offset must be a non-negative integer.' });
    }

    const actionFilter = typeof req.query.action === 'string' ? req.query.action.trim() : '';
    const resourceFilter =
      typeof req.query.resourceType === 'string' ? req.query.resourceType.trim() : '';
    const actorFilter = typeof req.query.actorUid === 'string' ? req.query.actorUid.trim() : '';

    const snap = await db.collection('audit_logs').get();
    const allLogs: any[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      if (actionFilter && data.action !== actionFilter) return;
      if (resourceFilter && data.resourceType !== resourceFilter) return;
      if (actorFilter && data.actorUid !== actorFilter) return;
      allLogs.push({
        id: docSnap.id,
        actorUid: data.actorUid,
        actorRole: data.actorRole,
        action: data.action,
        resourceType: data.resourceType,
        resourceId: data.resourceId,
        metadata: data.metadata || {},
        createdAt: data.createdAt,
        timestampMs: data.timestampMs,
      });
    });

    allLogs.sort((a, b) => Number(b.timestampMs || 0) - Number(a.timestampMs || 0));
    const paged = allLogs.slice(rawOffset, rawOffset + rawLimit);

    await writeAuditLog({
      actorUid: req.user!.uid,
      actorRole: req.user!.role || 'admin',
      action: 'admin.audit_logs_viewed',
      resourceType: 'audit_logs',
      resourceId: 'collection',
      metadata: {
        limit: rawLimit,
        offset: rawOffset,
        returnedCount: paged.length,
        hasActionFilter: Boolean(actionFilter),
      },
    });

    return res.json({
      logs: paged,
      total: allLogs.length,
      limit: rawLimit,
      offset: rawOffset,
    });
  } catch (err: any) {
    console.error('Get audit logs error:', err?.message || 'Unknown error');
    return res.status(500).json({ error: 'Failed to retrieve audit logs.' });
  }
};

/**
 * PATCH /api/admin/users/:uid/role
 * Admin-only role assignment with compatibility mapping and audit logging.
 */
export const updateUserRole = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const targetUid = req.params.uid.trim();
    if (targetUid === req.user!.uid) {
      return res.status(400).json({
        error: 'Administrators cannot change their own role.',
      });
    }
    const nextRole = normalizeRole(req.body.role);

    const userRef = db.collection('users').doc(targetUid);
    const snap = await userRef.get();
    const previousRole = snap.exists ? normalizeRole(snap.data()?.role) : null;

    await userRef.set(
      {
        uid: targetUid,
        role: nextRole,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );

    await writeAuditLog({
      actorUid: req.user!.uid,
      actorRole: req.user!.role || 'admin',
      action: 'admin.user_role_updated',
      resourceType: 'user',
      resourceId: targetUid,
      metadata: {
        previousRole,
        newRole: nextRole,
      },
    });

    return res.json({
      success: true,
      uid: targetUid,
      role: nextRole,
    });
  } catch (err: any) {
    console.error('Update user role error:', err?.message || 'Unknown error');
    return res.status(500).json({ error: 'Failed to update user role.' });
  }
};
