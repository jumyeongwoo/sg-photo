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

// 알림을 클릭했을 때 발생하는 이벤트
self.addEventListener('notificationclick', function(event) {
  // 1. 클릭된 알림창을 즉시 닫습니다.
  event.notification.close();

  // 알림을 보낼 때 data에 담아둔 url이 있으면 가져오고, 없으면 루트('/')를 기본값으로 씁니다.
  const targetUrl = event.notification.data && event.notification.data.url 
    ? event.notification.data.url 
    : '/';

  // 2. 현재 브라우저에 우리 앱이 켜져 있는지 체크하고 제어합니다.
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then(function(windowClients) {
        // 현재 열려있는 탭/앱 중에 우리 웹사이트 주소와 일치하는 게 있는지 확인합니다.
        for (let i = 0; i < windowClients.length; i++) {
          const client = windowClients[i];
          // 이미 켜져 있다면 해당 탭/앱으로 포커스를 맞춥니다.
          if (client.url.includes(self.location.origin) && 'focus' in client) {
            return client.focus();
          }
        }
        
        // 만약 완전히 꺼져 있어서 켜진 창이 없다면, 새 창(웹앱)을 열어서 이동시킵니다.
        if (clients.openWindow) {
          return clients.openWindow(targetUrl);
        }
      })
  );
});