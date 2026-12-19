import { db } from '../config/firebase';
import admin from '../config/firebase';

export interface SmsDeliveryResult {
  channel: 'sms';
  status: 'sent' | 'unavailable' | 'failed';
  delivered: boolean;
  sid?: string;
  reason?: string;
}

export interface PushDeliveryResult {
  channel: 'push';
  status: 'sent' | 'unavailable' | 'failed';
  deliveredCount: number;
  removedInvalidCount: number;
  reason?: string;
}

export interface PushSubscriptionRecord {
  id: string;
  farmerId: string;
  type: 'fcm' | 'webpush';
  token?: string;
  endpoint?: string;
  keys?: { p256dh?: string; auth?: string };
  userAgent?: string;
  createdAt: string;
  updatedAt: string;
}

const getTwilioClient = () => {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const auth = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_PHONE_NUMBER;
  if (!sid || !auth || !from) {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const twilio = require('twilio');
    return { client: twilio(sid, auth), from };
  } catch {
    return null;
  }
};

const E164_PHONE_REGEX = /^\+[1-9]\d{7,14}$/;

export const isValidE164Phone = (phone: unknown): phone is string =>
  typeof phone === 'string' && E164_PHONE_REGEX.test(phone.trim());

export const isValidFcmToken = (token: unknown): token is string => {
  if (typeof token !== 'string') return false;
  const trimmed = token.trim();
  return trimmed.length >= 20 && trimmed.length <= 4096 && !/\s/.test(trimmed);
};

/**
 * Sends an SMS via Twilio when configured.
 * Never reports an unavailable/simulated SMS as successfully delivered.
 */
export const deliverSmsNotification = async (
  phone: string,
  title: string,
  message: string
): Promise<SmsDeliveryResult> => {
  if (!isValidE164Phone(phone)) {
    return {
      channel: 'sms',
      status: 'unavailable',
      delivered: false,
      reason: 'Phone number must be in valid E.164 format (e.g., +919876543210).',
    };
  }

  const twilioCfg = getTwilioClient();
  if (!twilioCfg) {
    return {
      channel: 'sms',
      status: 'unavailable',
      delivered: false,
      reason: 'Twilio SMS credentials are not configured on the server.',
    };
  }

  try {
    const body = `Kisan Alert: ${title}\n${message}`.slice(0, 480);
    const result = await twilioCfg.client.messages.create({
      body,
      from: twilioCfg.from,
      to: phone.trim(),
    });
    return {
      channel: 'sms',
      status: 'sent',
      delivered: true,
      sid: result.sid,
    };
  } catch (err: any) {
    return {
      channel: 'sms',
      status: 'failed',
      delivered: false,
      reason: err?.message || 'Twilio delivery failed.',
    };
  }
};

/**
 * Delivers push notifications to a farmer's registered FCM tokens
 * and automatically prunes expired/invalid subscriptions.
 */
export const deliverPushToFarmer = async (
  farmerId: string,
  title: string,
  message: string,
  alertId: string,
  metadata?: { severity?: string; category?: string }
): Promise<PushDeliveryResult> => {
  try {
    const snap = await db.collection('users').doc(farmerId).collection('push_subscriptions').get();
    if (snap.empty) {
      return {
        channel: 'push',
        status: 'unavailable',
        deliveredCount: 0,
        removedInvalidCount: 0,
        reason: 'No active push subscriptions registered for this farmer.',
      };
    }

    const fcmDocs = snap.docs.filter((d) => d.data()?.type === 'fcm' && d.data()?.token);
    if (fcmDocs.length === 0) {
      return {
        channel: 'push',
        status: 'unavailable',
        deliveredCount: 0,
        removedInvalidCount: 0,
        reason: 'No valid FCM registration tokens found for this farmer.',
      };
    }

    let deliveredCount = 0;
    let removedInvalidCount = 0;
    const errorCodes: string[] = [];
    const messaging = admin.messaging();
    const severity = metadata?.severity || 'warning';
    const category = metadata?.category || 'weather';

    for (const subDoc of fcmDocs) {
      const token = String(subDoc.data().token).trim();
      if (!isValidFcmToken(token)) {
        await subDoc.ref.delete();
        removedInvalidCount += 1;
        continue;
      }

      try {
        await messaging.send({
          token,
          notification: { title, body: message },
          data: {
            alertId,
            title,
            body: message,
            severity,
            category,
            url: '/dashboard/alerts',
          },
          webpush: {
            fcmOptions: {
              link: '/dashboard/alerts',
            },
          },
        });
        deliveredCount += 1;
      } catch (err: any) {
        const code = typeof err?.code === 'string' ? err.code : 'messaging/send-failed';
        errorCodes.push(code);
        if (
          code === 'messaging/registration-token-not-registered' ||
          code === 'messaging/invalid-registration-token' ||
          code === 'messaging/mismatched-credential'
        ) {
          await subDoc.ref.delete();
          removedInvalidCount += 1;
        }
      }
    }

    return {
      channel: 'push',
      status: deliveredCount > 0 ? 'sent' : 'failed',
      deliveredCount,
      removedInvalidCount,
      ...(deliveredCount === 0 && errorCodes.length > 0 ? { reason: errorCodes[0] } : {}),
    };
  } catch (err: any) {
    return {
      channel: 'push',
      status: 'unavailable',
      deliveredCount: 0,
      removedInvalidCount: 0,
      reason: err?.message || 'Push delivery unavailable.',
    };
  }
};
