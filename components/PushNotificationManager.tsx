"use client";

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '';

export default function PushNotificationManager() {
  useEffect(() => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;

    const setupPush = async () => {
      // 1. 현재 로그인한 사용자 정보 가져오기
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const { data: userData } = await supabase
        .from('users')
        .select('student_id')
        .eq('email', session.user.email)
        .single();

      if (!userData?.student_id) return;

      // 2. 서비스 워커 등록
      const registration = await navigator.serviceWorker.register('/sw.js');
      
      // 3. 구독 생성
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
      });

      // 4. DB에 저장
      await supabase.from('push_subscriptions').upsert({
        student_id: userData.student_id,
        subscription: subscription
      }, { onConflict: 'student_id, subscription' });
    };

    Notification.requestPermission().then(permission => {
      if (permission === 'granted') setupPush();
    });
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