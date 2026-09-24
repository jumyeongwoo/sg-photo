"use client";

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import PushModal from './PushModal';

const PUSH_PROMPT_SHOWN_KEY = 'push_notification_prompted';

export default function PushNotificationManager() {
  const [showModal, setShowModal] = useState(false);
  
  // 🔥 커스텀 토스트 팝업 상태 관리
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // 팝업을 띄우고 3초 뒤에 자동으로 닫는 함수
  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(null);
    }, 3000);
  };

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (session) checkSubscription(session);
    });

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) checkSubscription(session);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const checkSubscription = async (session: any) => {
    try {
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
      
      const registration = await navigator.serviceWorker.register('/sw.js');
      const sub = await registration.pushManager.getSubscription();

      if (!sub) {
        const alreadyPrompted = localStorage.getItem(PUSH_PROMPT_SHOWN_KEY) === '1';
        if (!alreadyPrompted) {
          localStorage.setItem(PUSH_PROMPT_SHOWN_KEY, '1');
          setShowModal(true);
        }
      } else {
        await syncSubscriptionToDB(sub, session);
      }
    } catch (error) {
      console.error("구독 확인 중 에러:", error);
    }
  };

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

        const { data: { session } } = await supabase.auth.getSession();
        if (session) {
          await syncSubscriptionToDB(sub, session);
          // 🔥 투박한 alert 대신 예쁜 커스텀 팝업 호출!
          showToast("🔔 알림 설정이 완료되었습니다!");
        }
      } else {
        // 🔥 거부했을 때도 커스텀 팝업(빨간색 테마) 호출
        showToast("알림 권한이 거부되었습니다.", "error");
      }
    } catch (error) {
      console.error("알림 설정 에러:", error);
    }
  };

  const syncSubscriptionToDB = async (sub: PushSubscription, session: any) => {
    try {
      const subJson = JSON.parse(JSON.stringify(sub));

      const { data: userData } = await supabase
        .from('users')
        .select('student_id')
        .ilike('email', session.user.email)
        .single();

      if (!userData?.student_id) return;

      const { data: existingSubs } = await supabase
        .from('push_subscriptions')
        .select('id, subscription')
        .eq('student_id', userData.student_id);

      const isDuplicate = existingSubs?.some(
        (row) => row.subscription?.endpoint === subJson.endpoint
      );

      if (!isDuplicate) {
        const { error } = await supabase.from('push_subscriptions').insert({
          student_id: userData.student_id,
          subscription: subJson
        });
        if (error) console.error("DB 저장 실패:", error);
      }
    } catch (err) {
      console.error("동기화 로직 에러:", err);
    }
  };

  return (
    <>
      <PushModal isOpen={showModal} onClose={() => setShowModal(false)} onConfirm={handleConfirm} />

      {/* 🔥 커스텀 토스트 팝업 UI (화면 하단 중앙에 표시) */}
      {toast && (
        <div className="fixed bottom-10 left-1/2 transform -translate-x-1/2 z-[100] transition-all duration-500 ease-in-out">
          <div 
            className={`px-6 py-3 rounded-full shadow-2xl text-sm font-medium border flex items-center gap-2 
              ${toast.type === 'success' 
                ? 'bg-neutral-800 text-white border-neutral-700' 
                : 'bg-red-900/90 text-red-100 border-red-700' // 에러 발생 시 붉은 톤
              }`}
          >
            {toast.message}
          </div>
        </div>
      )}
    </>
  );
}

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