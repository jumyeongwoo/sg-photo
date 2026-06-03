"use client";

import { useEffect } from 'react';
import { supabase } from '@/lib/supabase';

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '';

export default function PushNotificationManager() {
  useEffect(() => {
    // 1. 서비스 워커와 푸시 매니저 지원 여부 확인
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      console.warn("이 브라우저는 푸시 알림을 지원하지 않습니다.");
      return;
    }

    const setupPush = async () => {
      try {
        // 2. 현재 로그인한 사용자 세션 확인
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) return;

        const registration = await navigator.serviceWorker.register('/sw.js');

        // 서비스 워커가 완전히 활성화될 때까지 기다림
        await navigator.serviceWorker.ready;
        
        let subscription = await registration.pushManager.getSubscription();
        if (!subscription) {
          subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
          });
        }

        // 5. DB에서 학번 찾기
        const { data: userData } = await supabase
          .from('users')
          .select('student_id')
          .eq('email', session.user.email)
          .single();

        if (userData?.student_id) {
          // 6. [방법 2] 수동으로 기존 데이터 확인 후 업데이트 또는 삽입
          const { data: existing } = await supabase
            .from('push_subscriptions')
            .select('id')
            .eq('student_id', userData.student_id)
            .maybeSingle();

          if (existing) {
            // 이미 있으면 업데이트
            await supabase
              .from('push_subscriptions')
              .update({ subscription: JSON.parse(JSON.stringify(subscription)) })
              .eq('student_id', userData.student_id);
            console.log("기존 구독 정보 업데이트 완료");
          } else {
            // 없으면 삽입
            await supabase
              .from('push_subscriptions')
              .insert({
                student_id: userData.student_id,
                subscription: JSON.parse(JSON.stringify(subscription))
              });
            console.log("새로운 구독 정보 저장 완료");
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

// VAPID 키 변환 도우미 함수
function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
  return outputArray;
}