"use client";

import { useEffect } from 'react';
import { supabase } from '@/lib/supabase';

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '';

export default function PushNotificationManager() {
  useEffect(() => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;

    const setupPush = async () => {
      try {
        // 1. 현재 로그인한 사용자 세션 확인
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) return;

        // 2. 서비스 워커 등록
        const registration = await navigator.serviceWorker.register('/sw.js');
        
        // 3. 푸시 구독 생성 (이미 있다면 가져오고, 없으면 새로 생성)
        let subscription = await registration.pushManager.getSubscription();
        if (!subscription) {
          subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
          });
        }

        // 4. DB에서 학번 찾기
        const { data: userData } = await supabase
          .from('users')
          .select('student_id')
          .eq('email', session.user.email)
          .single();

        if (userData?.student_id) {
          // 5. DB에 구독 정보 저장 (upsert 사용)
          // onConflict를 사용하려면 해당 컬럼이 UNIQUE 제약조건이 있어야 합니다.
          const { error } = await supabase
            .from('push_subscriptions')
            .upsert({
              student_id: userData.student_id,
              subscription: JSON.parse(JSON.stringify(subscription))
            }, { onConflict: 'student_id' });

          if (error) {
            console.error("DB 저장 에러:", error);
          } else {
            console.log("푸시 알림 구독 및 DB 저장 완료!");
          }
        }
      } catch (err) {
        console.error("푸시 알림 설정 중 에러:", err);
      }
    };

    // 알림 권한 요청 및 실행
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