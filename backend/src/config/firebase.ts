import * as admin from 'firebase-admin';
import dotenv from 'dotenv';

dotenv.config();

const normalizePrivateKey = (raw?: string): string | undefined => {
  if (!raw) return undefined;
  const unwrapped = raw.trim().replace(/^["']|["']$/g, '');
  return unwrapped.replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n');
};

const parseServiceAccountEnv = (): {
  projectId?: string;
  clientEmail?: string;
  privateKey?: string;
} => {
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      return {
        projectId: typeof parsed.project_id === 'string' ? parsed.project_id.trim() : undefined,
        clientEmail: typeof parsed.client_email === 'string' ? parsed.client_email.trim() : undefined,
        privateKey: normalizePrivateKey(parsed.private_key),
      };
    } catch {
      console.error('⚠️  FIREBASE_SERVICE_ACCOUNT_JSON could not be parsed.');
    }
  }
  return {
    projectId: process.env.FIREBASE_PROJECT_ID?.trim(),
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL?.trim(),
    privateKey: normalizePrivateKey(process.env.FIREBASE_PRIVATE_KEY),
  };
};

if (!admin.apps.length) {
  const { projectId, clientEmail, privateKey } = parseServiceAccountEnv();

  if (projectId && clientEmail && privateKey) {
    try {
      admin.initializeApp({
        credential: admin.credential.cert({
          projectId,
          clientEmail,
          privateKey,
        }),
        storageBucket: `${projectId}.appspot.com`,
      });
    } catch (err: any) {
      console.error('⚠️  Firebase Admin cert initialization failed:', err?.message || 'Unknown error');
      admin.initializeApp({
        projectId: projectId || 'demo-kisan-alert',
      });
    }
  } else {
    admin.initializeApp({
      projectId: projectId || 'demo-kisan-alert',
    });
    console.warn('⚠️  Firebase Admin initialized without service account credentials. Some features may not work.');
  }
}

export const db = admin.firestore();
export const auth = admin.auth();
export const storage = admin.storage();
export default admin;
