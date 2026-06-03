"use client";

import { useEffect } from 'react';
import { supabase } from '@/lib/supabase';

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '';

export default function PushNotificationManager() {
  useEffect(() => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      console.error("이 브라우저는 푸시 알림을 지원하지 않습니다.");
      return;
    }

    const setupPush = async () => {
      try {
        // 1. 세션 확인
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) return;

        // 2. 서비스 워커 등록
        const registration = await navigator.serviceWorker.register('/sw.js');
        console.log("서비스 워커 등록 완료:", registration);

        // 3. 푸시 구독 (이미 구독 중인지 확인)
        let subscription = await registration.pushManager.getSubscription();
        
        if (!subscription) {
          subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
          });
          console.log("새로운 푸시 구독 생성됨:", subscription);
        }

        // 4. Supabase에 저장
        const { data: userData } = await supabase
          .from('users')
          .select('student_id')
          .eq('email', session.user.email)
          .single();

        if (userData?.student_id) {
          const { error } = await supabase.from('push_subscriptions').upsert({
        if (userData?.student_id) {
  // 1. 기존 데이터가 있는지 먼저 확인 (수동 방식)
  const { data: existing } = await supabase
    .from('push_subscriptions')
    .select('id')
    .eq('student_id', userData.student_id)
    .single();

  if (existing) {
    // 2. 이미 있으면 업데이트
    await supabase
      .from('push_subscriptions')
      .update({ subscription: subscription })
      .eq('student_id', userData.student_id);
  } else {
    // 3. 없으면 삽입
    await supabase
      .from('push_subscriptions')
      .insert({
        student_id: userData.student_id,
        subscription: subscription
      });
  }
}
          }, { onConflict: 'student_id' }); // student_id가 PK 혹은 유니크라면 onConflict 지정

          if (error) console.error("DB 저장 에러:", error);
          else console.log("DB 저장 성공!");
        }
      } catch (err) {
        console.error("푸시 알림 설정 중 에러:", err);
      }
    };

    // 알림 권한 확인
    if (Notification.permission === 'granted') {
      setupPush();
    } else if (Notification.permission !== 'denied') {
      Notification.requestPermission().then(permission => {
        if (permission === 'granted') setupPush();
      });
    }
  }, []);

  return null;
}

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
  return outputArray;
}