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
    // 1. 서비스 워커 등록
    const registration = await navigator.serviceWorker.register('/sw.js');
    const sub = await registration.pushManager.getSubscription();

    // 2. 이미 구독 중이면 DB 저장/확인 생략
    if (!sub) {
      // 구독이 없으면 모달 띄우기
      setShowModal(true);
    }
  };

  const handleConfirm = async () => {
    setShowModal(false);
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      // 실제 구독 로직 실행
      const registration = await navigator.serviceWorker.ready;
      const sub = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!)
      });
      // DB 저장 로직(이전 코드와 동일) 생략
      alert("알림 설정이 완료되었습니다!");
    }
  };

  return <PushModal isOpen={showModal} onClose={() => setShowModal(false)} onConfirm={handleConfirm} />;
}