// 웹 푸시 구독에 필요한 VAPID 공개키 변환 — PushNotificationManager(최초 구독)와
// ResetPushNotificationButton(재설정)이 똑같은 로직을 쓰므로 공용으로 뺌.
export function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}
