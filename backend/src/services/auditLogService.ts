import { db } from '../config/firebase';
import { normalizeRole } from '../middleware/auth';

export interface AuditLogInput {
  actorUid: string;
  actorRole: string;
  action: string;
  resourceType: string;
  resourceId: string;
  metadata?: Record<string, unknown>;
}

const SENSITIVE_KEY_PATTERN =
  /(password|pass|secret|token|apikey|api_key|privatekey|private_key|authorization|cookie|phone|mobile|fcm)/i;

export const sanitizeAuditMetadata = (
  raw?: Record<string, unknown>
): Record<string, unknown> => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (SENSITIVE_KEY_PATTERN.test(k)) continue;
    if (v === undefined) continue;
    if (typeof v === 'string') {
      clean[k] = v.slice(0, 200);
    } else if (typeof v === 'number' || typeof v === 'boolean' || v === null) {
      clean[k] = v;
    } else if (Array.isArray(v)) {
      clean[k] = v.slice(0, 20).map((item) =>
        typeof item === 'string' ? item.slice(0, 100) : item
      );
    }
  }
  return clean;
};

/**
 * Persists a server-side audit log entry in Firestore `audit_logs`.
 * Never throws so primary operations are not crashed by audit storage errors.
 */
export const writeAuditLog = async (input: AuditLogInput): Promise<void> => {
  try {
    const now = new Date();
    const docId = `audit_${now.getTime()}_${Math.random().toString(36).slice(2, 8)}`;
    await db.collection('audit_logs').doc(docId).set({
      actorUid: String(input.actorUid || 'system'),
      actorRole: normalizeRole(input.actorRole),
      action: String(input.action).slice(0, 100),
      resourceType: String(input.resourceType).slice(0, 60),
      resourceId: String(input.resourceId).slice(0, 128),
      metadata: sanitizeAuditMetadata(input.metadata),
      createdAt: now.toISOString(),
      timestampMs: now.getTime(),
    });
  } catch (err: any) {
    console.error('Audit log write failed:', err?.message || 'Unknown error');
  }
};
