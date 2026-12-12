self.addEventListener('push', (event) => {
  let payload = { title: 'ReWearX', message: 'You have a new notification' };
  try {
    if (event.data) payload = event.data.json();
  } catch {
    if (event.data) payload.message = event.data.text();
  }

  event.waitUntil(
    self.registration.showNotification(payload.title || 'ReWearX', {
      body: payload.message || '',
      icon: '/assets/logo.png',
      badge: '/assets/logo.png',
      data: payload.data || {},
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) return client.focus();
      }
      if (clients.openWindow) return clients.openWindow('/notifications');
    })
  );
});
