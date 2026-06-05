"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { 
  GraduationCap, Clapperboard, Package, Sparkles, Crown, Camera,
  AlertTriangle, CheckCircle, HelpCircle, Lightbulb, X, Hourglass, ClipboardCheck
} from 'lucide-react';

const formatDateTimeClean = (dateStr: string) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  const Y = d.getFullYear();
  const M = String(d.getMonth() + 1).padStart(2, '0');
  const D = String(d.getDate()).padStart(2, '0');
  const H = String(d.getHours()).padStart(2, '0');
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${Y}/${M}/${D} ${H}:${m}`;
};

const formatDateTimeWithSeconds = (dateStr: string) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  const Y = d.getFullYear();
  const M = String(d.getMonth() + 1).padStart(2, '0');
  const D = String(d.getDate()).padStart(2, '0');
  const H = String(d.getHours()).padStart(2, '0');
  const m = String(d.getMinutes()).padStart(2, '0');
  const s = String(d.getSeconds()).padStart(2, '0');
  return `${Y}/${M}/${D} ${H}:${m}:${s}`;
};

export default function AdminApprovals() {
  const [session, setSession] = useState<any>(null);
  const [userInfo, setUserInfo] = useState<any>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  
  const [pendingStudioGroups, setPendingStudioGroups] = useState<any[]>([]);
  const [pendingRentalList, setPendingRentalList] = useState<any[]>([]);
  const [expandedStudioGroups, setExpandedStudioGroups] = useState<number[]>([]);

  const [customAlert, setCustomAlert] = useState<{ 
    show: boolean, message: React.ReactNode | string, type?: 'alert' | 'confirm', onConfirm?: () => void 
  }>({ show: false, message: '', type: 'alert' });

  const [penaltyModal, setPenaltyModal] = useState({
    show: false, targets: [] as { name: string, studentId: string, role: string, deptInfo: string }[], reason: '', points: 1, isLoading: false
  });

  const [penaltyResultModal, setPenaltyResultModal] = useState({
    show: false, results: [] as { name: string, studentId: string, added: number, total: number }[]
  });

  const [now, setNow] = useState(new Date());

  useEffect(() => { const timer = setInterval(() => setNow(new Date()), 10000); return () => clearInterval(timer); }, []);

  useEffect(() => {
    if (customAlert.show || penaltyModal.show || penaltyResultModal.show) document.body.style.overflow = 'hidden';
    else document.body.style.overflow = '';
    return () => { document.body.style.overflow = ''; };
  }, [customAlert.show, penaltyModal.show, penaltyResultModal.show]);

  useEffect(() => {
    const validateSessionAndFetchData = async (currentSession: any) => {
      if (!currentSession) return window.location.href = '/';
      const userEmail = currentSession.user.email;
      const { data: userData, error } = await supabase.from('users').select('*').eq('email', userEmail).single();

      if (error || !userData) { await supabase.auth.signOut(); setSession(null); setCustomAlert({ show: true, message: '시스템에 등록되지 않은 이메일입니다.', onConfirm: () => { window.location.href = '/'; } }); setIsAuthLoading(false); return; }
      if (userData.role !== '조교' && userData.role !== '근로' && userData.role !== '근로학생') { setCustomAlert({ show: true, message: '권한이 없습니다.', onConfirm: () => { window.location.href = '/'; } }); setIsAuthLoading(false); return; }
      
      setUserInfo({ prefix: userData.class_name ? `[${userData.grade}학년/${userData.class_name}반] ` : `[${userData.grade}] `, name: userData.name || '사용자', studentId: ` (${userData.student_id || ''})`, role: userData.role || '조교' });
      setSession(currentSession); fetchPendingLists(); setIsAuthLoading(false);
    };
    supabase.auth.getSession().then(({ data: { session } }) => { validateSessionAndFetchData(session); });
  }, []);

  useEffect(() => {
    if (!userInfo) return;
    const adminChannel = supabase.channel('admin_approvals_realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'users' }, fetchPendingLists)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'studio_reservations' }, fetchPendingLists)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'studio_schedules' }, fetchPendingLists)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'equipment_rentals' }, fetchPendingLists)
      .subscribe();
    return () => { supabase.removeChannel(adminChannel); };
  }, [userInfo]);

  const fetchPendingLists = async () => {
    try {
      const { data: allSchedules } = await supabase.from('studio_schedules').select('*');
      const { data: srData } = await supabase.from('studio_reservations').select('*').eq('status', '대기중').order('created_at', { ascending: true });
      let groupedStudio: any[] = [];
      
      if (srData && srData.length > 0 && allSchedules) {
        const studentIds = [...new Set(srData.map(r => r.student_id))];
        const { data: usersData } = await supabase.from('users').select('name, student_id').in('student_id', studentIds);
        const groupMap = srData.reduce((acc: any, cur: any) => {
          if (!acc[cur.schedule_id]) {
            const matchSched = allSchedules.find(s => s.id === cur.schedule_id);
            if (!matchSched) return acc; 
            acc[cur.schedule_id] = { schedule_id: cur.schedule_id, schedule_name: matchSched.schedule_name, usage_start_time: matchSched.usage_start_time, usage_end_time: matchSched.usage_end_time, apply_start_time: matchSched.apply_start_time, apply_end_time: matchSched.apply_end_time, reservations: [] };
          }
          acc[cur.schedule_id].reservations.push({ 
            ...cur, 
            user_name: usersData?.find(u => u.student_id === cur.student_id)?.name || '알 수 없음', 
            studio_room: cur.studio_room || '스튜디오',
            schedule_name: allSchedules.find(s => s.id === cur.schedule_id)?.schedule_name || '스케줄'
          });
          return acc;
        }, {});
        
        groupedStudio = (Object.values(groupMap) as any[]).sort((a, b) => 
          new Date(a.usage_start_time).getTime() - new Date(b.usage_start_time).getTime()
        );
      }
      setPendingStudioGroups(groupedStudio);

      const { data: resRental } = await supabase.from('equipment_rentals').select('*').eq('status', '대기중').order('created_at', { ascending: true });
      let erData: any[] = [];
      if (resRental && resRental.length > 0) {
        const rentalStudentIds = [...new Set(resRental.map(r => r.student_id))];
        const { data: rentalUsersData } = await supabase.from('users').select('name, student_id').in('student_id', rentalStudentIds);
        erData = resRental.map(rental => ({ ...rental, user_name: rentalUsersData?.find(u => u.student_id === rental.student_id)?.name || '알 수 없음' }));
      }
      setPendingRentalList(erData);
    } catch (error) { console.error(error); }
  };

  const toggleStudioGroup = (id: number) => { setExpandedStudioGroups(prev => prev.includes(id) ? prev.filter(groupId => groupId !== id) : [...prev, id]); };

  const handleUpdateStatus = (type: 'studio' | 'rental', item: any, newStatus: '승인됨' | '거절됨') => {
    const isApprove = newStatus === '승인됨';
    const actionNode = isApprove ? <span className="text-emerald-400 font-extrabold text-lg">승인</span> : <span className="text-red-400 font-extrabold text-lg">거절</span>;
    const targetName = type === 'studio' ? '스튜디오 예약' : '기자재 반출 예약';
    
    let detailBox = (
      <div className="mt-4 p-3 bg-neutral-950 border border-neutral-800 rounded-xl text-[13px] text-neutral-300 flex items-center justify-center gap-2 shadow-inner">
        <span className="font-extrabold text-neutral-200">[{type === 'studio' ? item.studio_room : (item.equipment_name || '기자재')}]</span>
        <Crown className="w-3.5 h-3.5 text-amber-500" />
        <span className="font-medium">{item.user_name}({item.student_id})</span>
      </div>
    );

    setCustomAlert({
      show: true, type: 'confirm',
      message: ( <div className="flex flex-col text-center"><p className="text-base font-medium text-neutral-200 break-keep">해당 {targetName} 건을 <br/>{actionNode} 처리하시겠습니까?</p>{detailBox}</div> ),
      onConfirm: async () => {
        const tableName = type === 'studio' ? 'studio_reservations' : 'equipment_rentals';
        const { error } = await supabase.from(tableName).update({ status: newStatus }).eq('id', item.id);
        
        if (error) { setCustomAlert({ show: true, message: '상태 업데이트 중 오류가 발생했습니다.', type: 'alert' }); } 
        else {
          setCustomAlert({ show: true, message: <p className="font-medium">성공적으로 {actionNode} 처리되었습니다.</p>, type: 'alert' });
          fetchPendingLists(); 
          try {
            const itemName = type === 'studio' ? `${item.schedule_name}/${item.studio_room}` : (item.equipment_name || '기자재');
            const displayStatus = newStatus.replace('됨', ''); 

            const targetIds = [item.student_id];
            if (item.team_members) {
              item.team_members.split(/[,/]/).forEach((m: string) => {
                const match = m.match(/(.+?)\s*\((.+?)\)/);
                if (match && !match[2].trim().includes('외부') && !targetIds.includes(match[2].trim())) targetIds.push(match[2].trim());
              });
            }
            await fetch('/api/send-notification', { 
              method: 'POST', 
              headers: { 'Content-Type': 'application/json' }, 
              body: JSON.stringify({ 
                title: type === 'studio' ? `🏢 스튜디오 예약 ${displayStatus}` : `📦 기자재 반출 ${displayStatus}`, 
                body: `신청하신 [${itemName}] 예약이 ${displayStatus} 처리되었습니다.`, 
                targetStudentIds: targetIds 
              }) 
            });
          } catch (err) {}
        }
      }
    });
  };

  const openPenaltyModal = async (item: any) => {
    const rawTargets: { name: string, studentId: string, role: string }[] = [{ name: item.user_name, studentId: item.student_id, role: '신청자' }];
    if (item.team_members) {
      item.team_members.split(/[,/]/).forEach((m: string) => {
        const match = m.match(/(.+?)\s*\((.+?)\)/);
        if (match && !match[2].trim().includes('외부') && !rawTargets.some(t => t.studentId === match[2].trim())) rawTargets.push({ name: match[1].trim(), studentId: match[2].trim(), role: '인원' });
      });
    }
    const { data: usersData } = await supabase.from('users').select('student_id, grade, class_name').in('student_id', rawTargets.map(t => t.studentId));
    setPenaltyModal({ show: true, reason: '', points: 1, isLoading: false, targets: rawTargets.map(t => { const matchUser = usersData?.find(u => u.student_id === t.studentId); return { ...t, deptInfo: matchUser ? (matchUser.grade && matchUser.class_name ? `${matchUser.grade}학년 ${matchUser.class_name}반` : (matchUser.grade ? `${matchUser.grade}학년` : (matchUser.class_name ? `${matchUser.class_name}반` : '정보 없음'))) : '미가입/정보없음' }; }) });
  };

  // 🔥 API 호출 및 푸시 알림 발송으로 완벽하게 연동
  const executePenalty = async () => {
    if (!penaltyModal.reason.trim()) return alert("패널티 사유를 입력해주세요.");
    setPenaltyModal(prev => ({ ...prev, isLoading: true }));
    
    const results = [];
    const pointsToApply = Number(penaltyModal.points);
    const reasonText = penaltyModal.reason.trim();
    
    for (const target of penaltyModal.targets) {
      try {
        // 1. 패널티 API 호출
        const response = await fetch('/api/penalties', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            student_id: target.studentId,
            points: pointsToApply,
            reason: reasonText
          })
        });

        if (response.ok) {
          const resData = await response.json();
          results.push({ 
            name: target.name, 
            studentId: target.studentId, 
            added: pointsToApply, 
            total: resData.finalPoints 
          });

          // 2. 푸시 알림 전송 API 호출 (성공한 경우에만 발송)
          await fetch('/api/send-notification', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: `🚨 패널티 부여 안내`,
              body: `관리자에 의해 패널티 점수가 부여되었습니다. (+${pointsToApply}점)\n사유: ${reasonText}`,
              targetStudentIds: [target.studentId]
            })
          });

        } else {
          console.error(`학번 ${target.studentId} 패널티 부과 실패`);
        }
      } catch (err) {
        console.error(err);
      }
    }
    
    setPenaltyModal({ show: false, targets: [], reason: '', points: 1, isLoading: false });
    setPenaltyResultModal({ show: true, results });
  };

  const handleLogout = async () => { await supabase.auth.signOut(); window.location.href = '/'; };
  const getRoleBadge = (role: string) => { switch (role) { case '조교': return "bg-red-500/10 text-red-400 border-red-500/20"; case '근로': case '근로학생': return "bg-blue-500/10 text-blue-400 border-blue-500/20"; default: return "bg-green-500/10 text-green-400 border-green-500/20"; } };
  
  if (isAuthLoading) return null;
  const totalStudioPendingCount = pendingStudioGroups.reduce((acc, group) => acc + group.reservations.length, 0);

  return (
    <div className="w-full p-4 md:p-8 font-sans selection:bg-amber-500/30">
      <style dangerouslySetInnerHTML={{__html: `
        .custom-scrollbar::-webkit-scrollbar { width: 8px; } .custom-scrollbar::-webkit-scrollbar-track { background: #171717; border-radius: 9999px; } .custom-scrollbar::-webkit-scrollbar-thumb { background: #404040; border-radius: 9999px; } .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #52525B; }
        .no-spinner::-webkit-inner-spin-button, .no-spinner::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; } .no-spinner { -moz-appearance: textfield; }
      `}}/>

      {customAlert.show && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 md:p-8 w-full max-w-sm shadow-2xl relative flex flex-col items-center text-center">
            <div className="w-12 h-12 bg-neutral-800 border border-neutral-700 rounded-full flex items-center justify-center mb-5">
              {customAlert.type === 'confirm' ? <HelpCircle className="w-6 h-6 text-amber-500" /> : <Lightbulb className="w-6 h-6 text-amber-500" />}
            </div>
            <div className="w-full mb-8">{customAlert.message}</div>
            <div className="flex gap-3 w-full">
              {customAlert.type === 'confirm' && <button onClick={() => setCustomAlert({ ...customAlert, show: false })} className="flex-1 py-3 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-neutral-400 font-bold transition">취소</button>}
              <button onClick={() => { if (customAlert.onConfirm) customAlert.onConfirm(); if (customAlert.type === 'alert') setCustomAlert({ ...customAlert, show: false }); }} className="flex-1 py-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold transition shadow-lg shadow-amber-900/20">확인</button>
            </div>
          </div>
        </div>
      )}

      {penaltyModal.show && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-neutral-900 border border-red-500/30 rounded-2xl p-6 md:p-8 w-full max-w-md shadow-2xl relative flex flex-col text-left">
            <button onClick={() => setPenaltyModal({ ...penaltyModal, show: false })} className="absolute top-4 right-4 text-neutral-400 hover:text-white transition"><X className="w-5 h-5"/></button>
            <h3 className="text-xl font-extrabold text-neutral-100 flex items-center gap-2 mb-6 border-b border-neutral-800 pb-4">
              <AlertTriangle className="w-6 h-6 text-red-500" /> 패널티 부여
            </h3>
            <div className="space-y-5">
              <div>
                <label className="text-xs font-bold text-neutral-400 mb-2 block">부여 대상 (총 {penaltyModal.targets.length}명)</label>
                <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 flex flex-col gap-2 max-h-40 overflow-y-auto custom-scrollbar">
                  {penaltyModal.targets.map((t, i) => (
                    <div key={i} className="flex justify-between items-center bg-neutral-900 p-2.5 rounded-lg border border-neutral-800/50">
                      <div className="flex items-center gap-2">
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${t.role === '신청자' ? 'bg-amber-500/10 text-amber-500 border border-amber-500/20' : 'bg-neutral-800 text-neutral-400 border border-neutral-700'}`}>{t.role}</span>
                        <span className="text-sm text-neutral-200 font-bold">{t.name} <span className="text-xs text-neutral-500 font-medium ml-1">[{t.deptInfo}]</span></span>
                      </div>
                      <span className="text-xs text-neutral-500 font-mono">{t.studentId}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="flex gap-4">
                <div className="flex-1">
                  <label className="text-xs font-bold text-neutral-400 mb-2 block">부여 점수</label>
                  <div className="relative">
                    <input type="number" min="1" max="10" value={penaltyModal.points} onChange={e => setPenaltyModal({...penaltyModal, points: Number(e.target.value)})} className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-4 py-3 text-neutral-200 font-bold focus:outline-none focus:border-red-500/50 transition pr-8 no-spinner" />
                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-neutral-500 text-sm font-medium pointer-events-none">점</span>
                  </div>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-400 mb-2 block">패널티 부여 사유</label>
                <textarea value={penaltyModal.reason} onChange={e => setPenaltyModal({...penaltyModal, reason: e.target.value})} placeholder="패널티 부여 사유를 구체적으로 작성해주세요." className="w-full bg-neutral-950 border border-neutral-800 rounded-xl p-4 text-sm text-neutral-200 focus:outline-none focus:border-red-500/50 transition h-28 resize-none custom-scrollbar" />
              </div>
            </div>
            <div className="flex gap-3 w-full mt-8">
              <button onClick={() => setPenaltyModal({ ...penaltyModal, show: false })} className="flex-1 py-3.5 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-neutral-400 font-bold transition">취소</button>
              <button onClick={executePenalty} disabled={penaltyModal.isLoading} className="flex-1 py-3.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold transition shadow-lg shadow-red-900/20 disabled:opacity-50">{penaltyModal.isLoading ? '부여 중...' : '패널티 부여하기'}</button>
            </div>
          </div>
        </div>
      )}

      {penaltyResultModal.show && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-neutral-900 border border-emerald-500/30 rounded-2xl p-6 md:p-8 w-full max-w-sm shadow-2xl relative flex flex-col text-center">
            <CheckCircle className="w-16 h-16 text-emerald-500 mx-auto mb-4" />
            <h3 className="text-xl font-extrabold text-neutral-100 mb-2">패널티 부여 완료</h3>
            <p className="text-xs text-neutral-400 mb-6 break-keep">대상 학생들에게 성공적으로 패널티가 누적되었습니다.</p>
            <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 flex flex-col gap-2 max-h-48 overflow-y-auto custom-scrollbar mb-8 text-left">
              {penaltyResultModal.results.map((res, i) => (
                <div key={i} className="flex justify-between items-center bg-neutral-900 p-2.5 rounded-lg border border-neutral-800/50">
                  <div className="flex flex-col gap-0.5"><span className="text-sm text-neutral-200 font-bold">{res.name} <span className="text-xs text-neutral-500 font-mono font-medium">({res.studentId})</span></span></div>
                  <div className="flex flex-col items-end gap-1"><span className="text-[10px] text-red-400 font-bold">+{res.added}점</span><span className="text-xs font-extrabold bg-neutral-800 px-2 py-0.5 rounded text-neutral-300 border border-neutral-700">총 {res.total}점</span></div>
                </div>
              ))}
            </div>
            <button onClick={() => setPenaltyResultModal({ show: false, results: [] })} className="w-full py-3.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white font-bold transition border border-neutral-700">닫기</button>
          </div>
        </div>
      )}

      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-neutral-800 gap-4">
        <div>
            <h2 className="text-xl md:text-2xl font-bold text-neutral-100 flex items-center gap-2">
            <ClipboardCheck className="w-6 h-6 text-amber-500" /> 승인 대기 목록
          </h2>
          <p className="text-xs md:text-sm text-neutral-400 mt-1">학생들이 신청한 스튜디오 및 기자재 반출 예약을 검토하고 승인합니다.</p>
        </div>
        <div className="flex items-center space-x-3 w-full lg:w-auto justify-between lg:justify-end">
          <Link href="/" className="px-3 md:px-4 py-2 text-xs md:text-sm font-bold text-blue-400 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 rounded-xl transition shrink-0 flex items-center gap-1.5 shadow-sm">
            <GraduationCap className="w-4 h-4" /><span>학생</span>
          </Link>
          <div className="bg-neutral-900 border border-neutral-800 px-3 md:px-4 py-2 rounded-xl flex items-center space-x-3 truncate shadow-sm">
            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getRoleBadge(userInfo?.role || '조교')}`}>{userInfo?.role || '조교'}</span>
            <span className="text-xs md:text-sm font-medium text-neutral-300 truncate">{userInfo ? <>{userInfo.prefix}<span className="font-bold text-neutral-100">{userInfo.name}</span>{userInfo.studentId}</> : '사용자'}</span>
          </div>
          <button onClick={handleLogout} className="px-3 md:px-4 py-2 text-xs md:text-sm font-medium text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl hover:bg-red-500/20 hover:text-red-300 transition shrink-0 shadow-sm">로그아웃</button>
        </div>
      </header>

      <div className="w-full flex flex-col gap-6 md:gap-8 min-w-0">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8 items-start">
          <section className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 md:p-6 flex flex-col shadow-sm">
            <div className="flex items-center justify-between mb-5 border-b border-neutral-800 pb-4">
              <h3 className="text-sm md:text-base font-semibold text-neutral-100 flex items-center gap-2">
                <Camera className="w-5 h-5 text-indigo-400" /> 스튜디오 예약 대기
                <span className="text-xs font-bold bg-indigo-500/10 px-2 py-0.5 rounded-md text-indigo-400 border border-indigo-500/20 ml-2">총 {totalStudioPendingCount}건</span>
              </h3>
            </div>
            <div className="space-y-4">
              {pendingStudioGroups.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-neutral-500 text-sm border border-dashed border-neutral-800 rounded-xl"><Sparkles className="w-10 h-10 mb-3 text-neutral-600 opacity-50" /><p>현재 스튜디오 승인 대기 건이 없습니다.</p></div>
              ) : (
                pendingStudioGroups.map((group) => {
                  const isExpanded = expandedStudioGroups.includes(group.schedule_id);
                  const currentTime = now.getTime();
                  const isBookingActive = currentTime <= new Date(group.apply_end_time).getTime();
                  const bookingStatusText = isBookingActive ? "예약 진행 중" : "예약 마감";
                  const bookingStatusColor = isBookingActive ? "bg-blue-500/10 text-blue-400 border-blue-500/20" : "bg-neutral-800 text-neutral-400 border-neutral-700";
                  return (
                    <div key={group.schedule_id} className="bg-neutral-950 border border-neutral-800 rounded-xl overflow-hidden shadow-sm transition hover:border-neutral-700">
                      <button onClick={() => toggleStudioGroup(group.schedule_id)} className="w-full p-4 flex items-center justify-between bg-neutral-900/40 hover:bg-neutral-900 border-b border-transparent transition text-left outline-none" style={{ borderBottomColor: isExpanded ? '#262626' : 'transparent' }}>
                        <div className="flex flex-col gap-1.5 pr-4">
                          <div className="flex items-center gap-2 flex-wrap"><span className="font-extrabold text-neutral-200 text-sm">{group.schedule_name}</span><span className={`text-[10px] font-bold px-2 py-0.5 rounded border whitespace-nowrap flex items-center gap-1 ${bookingStatusColor}`}>{!isBookingActive && <Hourglass className="w-3 h-3" />} {bookingStatusText}</span></div>
                          <span className="text-[11px] text-neutral-400 font-medium">사용일시: {formatDateTimeClean(group.usage_start_time)} ~ {formatDateTimeClean(group.usage_end_time)}</span>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-[11px] font-bold bg-amber-500/10 text-amber-500 px-2.5 py-1 rounded-md border border-amber-500/20 whitespace-nowrap shadow-sm">{group.reservations.length}건 대기</span>
                          <div className="text-neutral-500 bg-neutral-950 p-2 rounded-full border border-neutral-800 flex items-center justify-center">
                            {isExpanded ? <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-3.5 h-3.5"><path strokeLinecap="round" strokeLinejoin="round" d="M4.5 15.75l7.5-7.5 7.5 7.5" /></svg> : <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-3.5 h-3.5"><path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" /></svg>}
                          </div>
                        </div>
                      </button>
                      {isExpanded && (
                        <div className="p-4 space-y-3 bg-neutral-950">
                          {group.reservations.map((item: any, idx: number) => (
                            <div key={item.id} className="p-4 bg-neutral-900/30 border border-neutral-800 rounded-lg flex flex-col gap-3 relative">
                              <div className="absolute top-4 right-4 flex items-center gap-2">
                                <span className="px-2.5 py-1.5 text-[10px] font-bold rounded-md bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 shadow-sm">선착순 {idx + 1}위</span>
                                <button onClick={(e) => { e.stopPropagation(); openPenaltyModal(item); }} className="w-7 h-7 flex items-center justify-center bg-red-500/10 text-red-500 border border-red-500/20 rounded-md hover:bg-red-500/20 transition shadow-sm" title="인원 전체 패널티 부여"><AlertTriangle className="w-4 h-4" /></button>
                              </div>
                              <div>
                                <span className="font-bold text-neutral-200 text-[15px] block mb-1 tracking-tight">{item.studio_room}</span>
                                <span className="text-[11px] text-neutral-400 font-medium block">신청일시: {formatDateTimeWithSeconds(item.created_at)}</span>
                              </div>
                              <div className="flex flex-col gap-1.5 text-[11px] text-neutral-400 mt-1">
                                <span className="flex items-start gap-2"><span className="font-semibold text-neutral-500 shrink-0 whitespace-nowrap w-24">신청 인원:</span> <span className="text-neutral-300 break-keep leading-relaxed"><span className="text-amber-400 font-bold">{item.user_name}({item.student_id})</span>{item.team_members && <span>, {item.team_members}</span>}</span></span>
                                <span className="flex items-start gap-2"><span className="font-semibold text-neutral-500 shrink-0 whitespace-nowrap w-24">카메라 기종:</span> <span className="text-neutral-400 break-keep">{item.camera || '없음'}</span></span>
                                <span className="flex items-start gap-2"><span className="font-semibold text-neutral-500 shrink-0 whitespace-nowrap w-24">추가 대여 기자재:</span> <span className="text-neutral-400 break-keep">{item.extra_equipment_codes || '없음'}</span></span>
                              </div>
                              {isBookingActive ? (
                                <div className="mt-2 pt-3 border-t border-neutral-800/50 flex justify-center"><span className="text-[11px] font-medium text-neutral-500 bg-neutral-900 px-3 py-1.5 rounded-lg border border-neutral-800 flex items-center gap-1.5"><Hourglass className="w-3.5 h-3.5" /> 예약이 마감된 후 승인 및 거절이 가능합니다.</span></div>
                              ) : (
                                <div className="flex gap-2 mt-2 pt-3 border-t border-neutral-800/50">
                                  <button onClick={() => handleUpdateStatus('studio', item, '승인됨')} className="flex-1 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/20 py-2.5 rounded-lg text-xs font-bold transition">승인</button>
                                  <button onClick={() => handleUpdateStatus('studio', item, '거절됨')} className="flex-1 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 py-2.5 rounded-lg text-xs font-bold transition">거절</button>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </section>

          <section className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 md:p-6 flex flex-col shadow-sm">
            <div className="flex items-center justify-between mb-5 border-b border-neutral-800 pb-4">
              <h3 className="text-sm md:text-base font-semibold text-neutral-100 flex items-center gap-2">
                <Package className="w-5 h-5 text-emerald-400" /> 외부 반출 예약 대기
                <span className="text-xs font-bold bg-emerald-500/10 px-2 py-0.5 rounded-md text-emerald-400 border border-emerald-500/20 ml-2">총 {pendingRentalList.length}건</span>
              </h3>
            </div>
            <div className="space-y-4">
              {pendingRentalList.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-neutral-500 text-sm border border-dashed border-neutral-800 rounded-xl"><Sparkles className="w-10 h-10 mb-3 text-neutral-600 opacity-50" /><p>현재 기자재 반출 승인 대기 건이 없습니다.</p></div>
              ) : (
                pendingRentalList.map((item) => (
                  <div key={item.id} className="p-5 bg-neutral-950 border border-neutral-800 rounded-xl flex flex-col gap-3 shadow-sm hover:border-neutral-700 transition">
                    <div className="flex justify-between items-start w-full gap-2">
                      <div>
                        <div className="flex items-center gap-2 mb-1.5">
                          <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-blue-500/10 text-blue-400 border border-blue-500/20 shrink-0">반출</span>
                          <span className="font-extrabold text-neutral-200 text-sm break-keep leading-tight">{item.equipment_name || '기자재 이름 없음'}</span>
                        </div>
                        <span className="text-[11px] text-neutral-400 font-medium block mt-1">신청일시: {formatDateTimeWithSeconds(item.created_at)}</span>
                      </div>
                    </div>
                    <div className="flex flex-col gap-1.5 text-[11px] text-neutral-400 bg-neutral-900/50 p-3 rounded-lg border border-neutral-800/50 mt-1">
                      <span className="flex items-start gap-2"><span className="font-semibold text-neutral-500 shrink-0 whitespace-nowrap w-16">신청자:</span> <span className="text-neutral-300 font-medium break-all">{item.user_name}({item.student_id})</span></span>
                      <span className="flex items-start gap-2"><span className="font-semibold text-neutral-500 shrink-0 whitespace-nowrap w-16">대여기간:</span> <span className="text-neutral-400 break-keep">{item.start_date ? formatDateTimeClean(item.start_date) : '-'} ~ {item.end_date ? formatDateTimeClean(item.end_date) : '-'}</span></span>
                      <span className="flex items-start gap-2"><span className="font-semibold text-neutral-500 shrink-0 whitespace-nowrap w-16">사유:</span> <span className="text-neutral-400 break-keep leading-relaxed">{item.purpose || '미기재'}</span></span>
                    </div>
                    <div className="flex gap-2 mt-2 pt-3 border-t border-neutral-800/50">
                      <button onClick={() => handleUpdateStatus('rental', item, '승인됨')} className="flex-1 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/20 py-2.5 rounded-lg text-xs font-bold transition">승인</button>
                      <button onClick={() => handleUpdateStatus('rental', item, '거절됨')} className="flex-1 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 py-2.5 rounded-lg text-xs font-bold transition">거절</button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}