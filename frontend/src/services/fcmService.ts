import axios from 'axios';
import type { User } from 'firebase/auth';
import {
  deleteToken,
  getMessaging,
  getToken,
  isSupported as isMessagingSupported,
  onMessage,
  type MessagePayload,
} from 'firebase/messaging';
import app from '../firebase/config';

export interface FcmEnableResult {
  registered: boolean;
  permission: NotificationPermission | 'unsupported';
  subscriptionId?: string;
  deviceLabel?: string;
  reason?: string;
}

export const getVapidPublicKey = (): string =>
  (import.meta.env.VITE_VAPID_PUBLIC_KEY || '').trim();

export const isVapidConfigured = (): boolean => getVapidPublicKey().length > 0;

export interface FcmDiagnostics {
  isSecureContext: boolean;
  vapidConfigured: boolean;
  permission: NotificationPermission | 'unsupported';
  serviceWorkerSupported: boolean;
  serviceWorkerActive: boolean;
  tokenRegistered: boolean;
  deviceLabel: string | null;
}

export const collectFcmDiagnostics = async (params: {
  permission: NotificationPermission | 'unsupported';
  tokenRegistered: boolean;
  deviceLabel: string | null;
}): Promise<FcmDiagnostics> => {
  const hasWindow = typeof window !== 'undefined';
  const swSupported = hasWindow && 'serviceWorker' in navigator;
  let swActive = false;
  if (swSupported) {
    try {
      const reg = await navigator.serviceWorker.getRegistration('/sw.js');
      swActive = Boolean(reg?.active);
    } catch {
      swActive = false;
    }
  }
  return {
    isSecureContext: hasWindow ? Boolean(window.isSecureContext) : false,
    vapidConfigured: isVapidConfigured(),
    permission: params.permission,
    serviceWorkerSupported: swSupported,
    serviceWorkerActive: swActive,
    tokenRegistered: params.tokenRegistered,
    deviceLabel: params.deviceLabel,
  };
};

export interface PrePermissionCheckInput {
  hasWindow: boolean;
  hasNotification: boolean;
  isSecureContext: boolean;
  permission: NotificationPermission | 'unsupported';
}

export const evaluatePrePermissionState = (
  input: PrePermissionCheckInput
): FcmEnableResult | null => {
  if (!input.hasWindow || !input.hasNotification) {
    return {
      registered: false,
      permission: 'unsupported',
      reason: 'Browser notifications are not supported on this device.',
    };
  }
  if (!input.isSecureContext) {
    return {
      registered: false,
      permission: input.permission,
      reason: 'Push notifications require HTTPS on mobile browsers.',
    };
  }
  if (input.permission === 'denied') {
    return {
      registered: false,
      permission: 'denied',
      reason:
        'Notifications are blocked for this site. In Android Chrome, tap the lock/tune icon in the address bar > Permissions > Notifications > Allow.',
    };
  }
  return null;
};

/**
 * Requests browser notification permission on explicit user action,
 * registers /sw.js, retrieves an FCM token via VAPID, and stores it on the backend.
 */
export const enableFcmPush = async (user: User | null, apiUrl: string): Promise<FcmEnableResult> => {
  const hasWindow = typeof window !== 'undefined';
  const hasNotification = hasWindow && 'Notification' in window;
  const blocked = evaluatePrePermissionState({
    hasWindow,
    hasNotification,
    isSecureContext: hasWindow ? Boolean(window.isSecureContext) : false,
    permission: hasNotification ? Notification.permission : 'unsupported',
  });
  if (blocked) {
    return blocked;
  }

  const permission =
    Notification.permission === 'granted'
      ? 'granted'
      : await Notification.requestPermission();
  if (permission !== 'granted') {
    return {
      registered: false,
      permission,
      reason:
        permission === 'denied'
          ? 'Notifications are blocked for this site. In Android Chrome, tap the lock/tune icon in the address bar > Permissions > Notifications > Allow.'
          : 'Notification permission was not granted.',
    };
  }

  if (!user) {
    return {
      registered: false,
      permission,
      reason: 'Sign in with a registered farmer account to enable remote FCM push.',
    };
  }

  const vapidKey = getVapidPublicKey();
  if (!vapidKey) {
    return {
      registered: false,
      permission,
      reason: 'VITE_VAPID_PUBLIC_KEY is not configured; remote FCM push is unavailable.',
    };
  }

  if (!('serviceWorker' in navigator)) {
    return {
      registered: false,
      permission,
      reason: 'Service Worker is not supported in this browser.',
    };
  }

  const supported = await isMessagingSupported().catch(() => false);
  if (!supported) {
    return {
      registered: false,
      permission,
      reason: 'Firebase Cloud Messaging is not supported in this browser context.',
    };
  }

  await navigator.serviceWorker.register('/sw.js');
  const activeRegistration = await navigator.serviceWorker.ready;
  const messaging = getMessaging(app);
  const fcmToken = await getToken(messaging, {
    vapidKey,
    serviceWorkerRegistration: activeRegistration,
  });

  if (!fcmToken) {
    return {
      registered: false,
      permission,
      reason: 'Could not obtain an FCM registration token.',
    };
  }

  const authToken = await user.getIdToken();
  const res = await axios.post(
    `${apiUrl}/farmer/push-subscriptions`,
    { type: 'fcm', token: fcmToken },
    { headers: { Authorization: `Bearer ${authToken}` } }
  );

  return {
    registered: true,
    permission,
    subscriptionId: res.data?.id,
    deviceLabel: typeof res.data?.deviceLabel === 'string' ? res.data.deviceLabel : undefined,
  };
};

/**
 * Unregisters the local FCM token and removes the farmer's backend push subscription.
 */
export const disableFcmPush = async (
  user: User | null,
  apiUrl: string,
  subscriptionId?: string | null
): Promise<void> => {
  const supported = await isMessagingSupported().catch(() => false);
  if (supported && isVapidConfigured()) {
    try {
      const messaging = getMessaging(app);
      await deleteToken(messaging);
    } catch {
      // Proceed to remove backend subscription even if local token deletion fails
    }
  }

  if (user) {
    const authToken = await user.getIdToken();
    const targetId = subscriptionId && subscriptionId.trim() ? subscriptionId.trim() : 'all';
    await axios.delete(`${apiUrl}/farmer/push-subscriptions/${encodeURIComponent(targetId)}`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });
  }
};

const FOREGROUND_DEDUP_TTL_MS = 60 * 1000;

export const shouldDisplayForegroundNotification = (
  dedupKey: string,
  seenMap: Map<string, number>,
  nowMs: number = Date.now(),
  ttlMs: number = FOREGROUND_DEDUP_TTL_MS
): boolean => {
  const prev = seenMap.get(dedupKey);
  if (typeof prev === 'number' && nowMs - prev < ttlMs) {
    return false;
  }
  seenMap.set(dedupKey, nowMs);
  return true;
};

/**
 * Subscribes to foreground FCM messages when the dashboard tab is active.
 * Displays both an in-app callback (toast) and a deduplicated system notification.
 */
export const subscribeForegroundFcm = async (
  onForegroundAlert: (payload: { title: string; body: string; alertId?: string; severity?: string }) => void
): Promise<(() => void) | null> => {
  if (typeof window === 'undefined' || !('Notification' in window)) return null;
  if (Notification.permission !== 'granted') return null;

  const supported = await isMessagingSupported().catch(() => false);
  if (!supported || !isVapidConfigured()) return null;

  const seenForeground = new Map<string, number>();
  const messaging = getMessaging(app);
  const unsubscribe = onMessage(messaging, (payload: MessagePayload) => {
    const title = payload.notification?.title || payload.data?.title || 'Kisan Alert';
    const body = payload.notification?.body || payload.data?.body || '';
    const alertId = payload.data?.alertId;
    const dedupKey = payload.messageId || alertId || `${title}|${body}`;

    if (!shouldDisplayForegroundNotification(dedupKey, seenForeground)) {
      return;
    }

    onForegroundAlert({
      title,
      body,
      alertId,
      severity: payload.data?.severity,
    });

    if (Notification.permission === 'granted' && 'serviceWorker' in navigator) {
      void navigator.serviceWorker.ready
        .then((reg) =>
          reg.showNotification(title, {
            body,
            icon: '/favicon.svg',
            badge: '/favicon.svg',
            tag: alertId || 'kisan-alert-fg',
            data: { url: payload.data?.url || '/dashboard/alerts', alertId },
          })
        )
        .catch(() => {
          // Ignore if service worker notification display is blocked
        });
    }
  });
  return unsubscribe;
};
