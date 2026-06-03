"use client";

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import PushModal from './PushModal';

export default function PushNotificationManager() {
  const [showModal, setShowModal] = useState(false);

  useEffect(() => {
    // 💡 Auth 상태 변화를 감지하여 로그인 완료 후에만 실행되도록 안전장치 추가
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (session) {
        checkSubscription(session);
      }
    });

    // 초기 로딩 시 세션 확인
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) checkSubscription(session);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  // 1. 상태 확인 (로그인 된 상태에서만 호출됨)
  const checkSubscription = async (session: any) => {
    try {
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
      
      const registration = await navigator.serviceWorker.register('/sw.js');
      const sub = await registration.pushManager.getSubscription();

      if (!sub) {
        // 기기에 구독 정보가 없으면 모달 띄우기
        setShowModal(true);
      } else {
        // 알림 허용은 되어있는데 DB에 저장이 안 된 경우를 대비해 백그라운드 동기화
        await syncSubscriptionToDB(sub, session);
      }
    } catch (error) {
      console.error("구독 확인 중 에러:", error);
    }
  };

  // 2. 모달창에서 '알림 켜기' 버튼 클릭 시
  const handleConfirm = async () => {
    setShowModal(false);
    
    try {
      const permission = await Notification.requestPermission();
      if (permission === 'granted') {
        const registration = await navigator.serviceWorker.ready;
        
        const sub = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!)
        });

        // 세션 다시 확인 후 DB 저장
        const { data: { session } } = await supabase.auth.getSession();
        if (session) {
          await syncSubscriptionToDB(sub, session);
          alert("알림 설정이 완료되었습니다!");
        }
      } else {
        alert("알림 권한이 거부되었습니다.");
      }
    } catch (error) {
      console.error("알림 설정 에러:", error);
    }
  };

  // 3. 🚨 가장 확실한 DB 저장 로직 (에러 방지용)
  const syncSubscriptionToDB = async (sub: PushSubscription, session: any) => {
    try {
      const subJson = JSON.parse(JSON.stringify(sub));

      // 학생 정보(학번) 가져오기
      const { data: userData } = await supabase
        .from('users')
        .select('student_id')
        .eq('email', session.user.email)
        .single();

      if (!userData?.student_id) return;

      // 해당 학생의 기존 구독 정보 모두 조회
      const { data: existingSubs } = await supabase
        .from('push_subscriptions')
        .select('id, subscription')
        .eq('student_id', userData.student_id);

      // 현재 기기(endpoint)가 이미 DB에 있는지 JS 배열에서 직접 확인 (가장 안전함)
      const isDuplicate = existingSubs?.some(
        (row) => row.subscription?.endpoint === subJson.endpoint
      );

      if (!isDuplicate) {
        // 중복이 아니면 무조건 새로 Insert
        const { error } = await supabase.from('push_subscriptions').insert({
          student_id: userData.student_id,
          subscription: subJson
        });
        
        if (error) console.error("DB 저장 실패 (자세히):", error);
        else console.log("푸시 알림 DB 저장 성공!");
      } else {
        console.log("이미 등록된 기기입니다. DB 저장을 건너뜁니다.");
      }
    } catch (err) {
      console.error("동기화 로직 에러:", err);
    }
  };

  return <PushModal isOpen={showModal} onClose={() => setShowModal(false)} onConfirm={handleConfirm} />;
}

// 타입스크립트 에러 방지를 위해 컴포넌트 밖으로 뺀 함수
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