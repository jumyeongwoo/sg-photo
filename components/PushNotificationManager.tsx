"use client";

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import PushModal from './PushModal';

export default function PushNotificationManager() {
  const [showModal, setShowModal] = useState(false);

  useEffect(() => {
    checkSubscription();
  }, []);

  const checkSubscription = async () => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
    
    const registration = await navigator.serviceWorker.register('/sw.js');
    const sub = await registration.pushManager.getSubscription();

    // 구독이 없으면 모달을 띄워 사용자 액션을 유도
    if (!sub) {
      setShowModal(true);
    }
  };

  const handleConfirm = async () => {
    setShowModal(false);
    
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      const registration = await navigator.serviceWorker.ready;
      
      const sub = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!)
      });

      // DB 저장 로직
      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        const { data: userData } = await supabase
          .from('users')
          .select('student_id')
          .eq('email', session.user.email)
          .single();

        if (userData?.student_id) {
          await supabase.from('push_subscriptions').insert({
            student_id: userData.student_id,
            subscription: JSON.parse(JSON.stringify(sub))
          });
        }
      }
      alert("알림 설정이 완료되었습니다!");
    }
  };

  return <PushModal isOpen={showModal} onClose={() => setShowModal(false)} onConfirm={handleConfirm} />;
}

// 빌드 에러 방지를 위해 컴포넌트 함수 밖 아래쪽에 배치
function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}