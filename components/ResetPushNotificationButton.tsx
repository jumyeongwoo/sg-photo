"use client";
import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { urlBase64ToUint8Array } from '@/lib/push';

// 알림을 설정해놨는데도 안 온다는 학생들이 가끔 있어서(브라우저/기기가 바뀌었거나 구독이
// 깨진 경우로 추정) 본인이 직접 기존 구독을 지우고 새로 등록할 수 있게 하는 버튼. "이
// 기기"의 구독만 지우고 새로 등록함 — 같은 학생이 다른 기기/브라우저(예: 폰 웹앱 +
// PC 브라우저)에도 등록해둔 알림은 건드리지 않음.
// 학생/관리자 페이지 전환 버튼 바로 앞자리에 둬서, 전환 버튼이 없는 일반 학생도(관리자 권한
// 없는 경우) 같은 자리에서 이 버튼만 보이게 함.
export default function ResetPushNotificationButton() {
  const [isResetting, setIsResetting] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const handleReset = async () => {
    if (isResetting) return;
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      showToast('이 브라우저는 푸시 알림을 지원하지 않습니다.', 'error');
      return;
    }
    setIsResetting(true);
    try {
      // 권한 요청을 제일 먼저, 다른 비동기 작업(세션 조회/DB 접근 등) 전에 호출함 — iOS
      // Safari 등 일부 모바일 브라우저는 버튼 클릭 직후(사용자 제스처로 인정되는 짧은
      // 시간) 호출된 requestPermission()만 실제 허용 팝업을 띄워주고, 그 사이에 네트워크
      // 요청이 여러 번 끼면(세션/DB 조회 등으로 시간이 지나버리면) 팝업이 아예 안 뜨고
      // 조용히 넘어가버림 — 그 상태에서 기존 구독을 지워버리면 재등록도 안 되고 알림도
      // 완전히 끊기는 문제가 있었음.
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        showToast('알림 권한이 거부되었습니다. 브라우저 설정에서 알림 권한을 허용해주세요.', 'error');
        return;
      }

      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { showToast('로그인이 필요합니다.', 'error'); return; }

      const { data: userData } = await supabase
        .from('users')
        .select('student_id')
        .ilike('email', session.user.email || '')
        .single();
      if (!userData?.student_id) { showToast('사용자 정보를 찾을 수 없습니다.', 'error'); return; }

      // 1) 이 기기에 남아있는 구독을 해제(재구독 전에 해제해야 브라우저가 기존 구독을
      //    그대로 돌려주지 않고 진짜 새 구독을 만들어줌). endpoint는 unsubscribe() 이후에는
      //    못 읽을 수 있어 미리 저장해둠.
      const registration = await navigator.serviceWorker.register('/sw.js');
      const existingSub = await registration.pushManager.getSubscription();
      const oldEndpoint = existingSub?.endpoint ?? null;
      if (existingSub) await existingSub.unsubscribe();

      // 2) DB에서도 "이 기기"의 기존 구독만 지움 — student_id로 통째로 지우면 같은 학생이
      //    다른 기기/브라우저에도 등록해둔 알림까지 같이 끊겨버려서, endpoint로 이 기기
      //    것만 찾아서 지움(다른 기기는 안 건드림).
      if (oldEndpoint) {
        const { data: existingRows } = await supabase
          .from('push_subscriptions')
          .select('id, subscription')
          .eq('student_id', userData.student_id);
        const staleRow = existingRows?.find((row) => row.subscription?.endpoint === oldEndpoint);
        if (staleRow) {
          await supabase.from('push_subscriptions').delete().eq('id', staleRow.id);
        }
      }

      // 3) 새 구독을 등록(권한은 위에서 이미 확보됨)
      const newSub = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!),
      });
      const subJson = JSON.parse(JSON.stringify(newSub));
      const { error } = await supabase.from('push_subscriptions').insert({
        student_id: userData.student_id,
        subscription: subJson,
      });
      if (error) throw error;

      showToast('🔔 알림이 재설정되었습니다!');
    } catch (err) {
      console.error('알림 재설정 에러:', err);
      showToast('알림 재설정 중 오류가 발생했습니다.', 'error');
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleReset}
        disabled={isResetting}
        className="px-3 md:px-4 py-2 text-xs md:text-sm font-bold text-sky-400 bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/20 rounded-lg transition shrink-0 flex items-center gap-1.5 shadow-sm disabled:opacity-60"
      >
        <RotateCcw className={`w-4 h-4 ${isResetting ? 'animate-spin' : ''}`} /><span>알림 재설정</span>
      </button>

      {toast && (
        <div className="fixed bottom-10 left-1/2 transform -translate-x-1/2 z-[100] transition-all duration-500 ease-in-out">
          <div
            className={`px-6 py-3 rounded-full shadow-2xl text-sm font-medium border flex items-center gap-2
              ${toast.type === 'success'
                ? 'bg-neutral-800 text-white border-neutral-700'
                : 'bg-red-900/90 text-red-100 border-red-700'
              }`}
          >
            {toast.message}
          </div>
        </div>
      )}
    </>
  );
}
