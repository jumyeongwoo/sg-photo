// public/sw.js
self.addEventListener('push', function(event) {
  if (!(self.Notification && self.Notification.permission === 'granted')) {
    return;
  }

  const data = event.data ? event.data.json() : {};
  const options = {
    body: data.body || '새로운 알림이 도착했습니다.',
    icon: '/icon-192-alert.png',
    badge: '/badge-92.png'
  };

  event.waitUntil(
    self.registration.showNotification(data.title || '알림', options)
  );
});