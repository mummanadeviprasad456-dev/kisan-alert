self.addEventListener('push', (event) => {
  let payload = {
    title: 'Kisan Alert',
    body: 'New personalized farm advisory available.',
    url: '/dashboard/alerts',
    alertId: '',
    severity: 'info',
    category: 'weather',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      const notif = parsed.notification || {};
      const data = parsed.data || {};
      payload = {
        title: notif.title || parsed.title || data.title || payload.title,
        body: notif.body || parsed.body || parsed.message || data.body || payload.body,
        url: data.url || parsed.url || notif.click_action || payload.url,
        alertId: data.alertId || parsed.alertId || '',
        severity: data.severity || parsed.severity || 'info',
        category: data.category || parsed.category || 'weather',
      };
    } catch {
      payload.body = event.data.text() || payload.body;
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/favicon.svg',
      badge: '/favicon.svg',
      tag: payload.alertId || undefined,
      data: {
        url: payload.url,
        alertId: payload.alertId,
        severity: payload.severity,
        category: payload.category,
      },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/dashboard/alerts';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsArr) => {
      for (const client of clientsArr) {
        if ('focus' in client) {
          if ('navigate' in client) {
            client.navigate(targetUrl);
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
