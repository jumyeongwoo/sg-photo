"use client";
import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import ResetPushNotificationButton from '@/components/ResetPushNotificationButton';
import { supabase } from '@/lib/supabase';
import { formatDateTimeClean, formatDateTimeWithSeconds, getRoleBadge } from '@/lib/utils';
import { useAdminAuth, useLogout } from '@/lib/hooks';
import {
  Truck, Search, ChevronLeft, ChevronRight,
  Plus, X, Edit, Trash2, AlertTriangle, CheckCircle,
  GraduationCap, User, FileText, CalendarX
} from 'lucide-react';

const toDatetimeLocal = (isoStr: string) => {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};

export default function AdminRental() {
  const { userInfo, isAuthLoading } = useAdminAuth();

  const [rentals, setRentals] = useState<any[]>([]);
  const [usersCache, setUsersCache] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('전체');
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 10;

  const [selectedRental, setSelectedRental] = useState<any>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formData, setFormData] = useState<any>({ id: null, student_id: '', equipment_codes: '', start_date: '', end_date: '', memo: '', status: '대기중' });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [penaltyModal, setPenaltyModal] = useState<{ show: boolean, targets: any[], reason: string, points: number, isLoading: boolean }>({ show: false, targets: [], reason: '', points: 1, isLoading: false });
  const [penaltyResultModal, setPenaltyResultModal] = useState<{ show: boolean, results: any[] }>({ show: false, results: [] });
  const [suspendDates, setSuspendDates] = useState<Record<string, string>>({});
  const [suspending, setSuspending] = useState<Record<string, boolean>>({});
  const [suspendedUntil, setSuspendedUntil] = useState<Record<string, string>>({});

  const applySuspend = async (studentId: string) => {
    const date = suspendDates[studentId];
    if (!date) return;
    setSuspending(prev => ({ ...prev, [studentId]: true }));
    await supabase.from('users').update({ penalty_end_date: `${date}T23:59:59` }).eq('student_id', studentId);
    setSuspending(prev => ({ ...prev, [studentId]: false }));
    setSuspendedUntil(prev => ({ ...prev, [studentId]: date }));
  };

  const [customAlert, setCustomAlert] = useState<any>({ show: false, message: '', type: 'alert', onConfirm: undefined });

  const [searchUserQuery, setSearchUserQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [formRepUser, setFormRepUser] = useState<any>(null);
  const [formAttendees, setFormAttendees] = useState<any[]>([]);
  const [searchAttendeeQuery, setSearchAttendeeQuery] = useState('');
  const [searchAttendeeResults, setSearchAttendeeResults] = useState<any[]>([]);
  const [isManualRep, setIsManualRep] = useState(false);
  const [manualRepInput, setManualRepInput] = useState('');

  useEffect(() => {
    if (customAlert.show || penaltyModal.show || penaltyResultModal.show || !!selectedRental || isFormOpen) document.body.style.overflow = 'hidden';
    else document.body.style.overflow = '';
    return () => { document.body.style.overflow = ''; };
  }, [customAlert.show, penaltyModal.show, penaltyResultModal.show, selectedRental, isFormOpen]);

  const handleLogout = useLogout();

  useEffect(() => {
    if (isAuthLoading) return;
    fetchData();
    const channel = supabase.channel('admin_rental_realtime').on('postgres_changes', { event: '*', schema: 'public', table: 'equipment_rentals' }, fetchData).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [isAuthLoading]);

  const fetchData = async () => {
    setLoading(true);
    const [rentalsReq, usersReq] = await Promise.all([
      supabase.from('equipment_rentals').select('*').order('created_at', { ascending: false }),
      supabase.from('users').select('name, student_id, grade, class_name'),
    ]);
    const usersData = usersReq.data || [];
    setUsersCache(usersData);
    const merged = (rentalsReq.data || []).map(r => ({ ...r, user: usersData.find(u => u.student_id === r.student_id) || null }));
    setRentals(merged);
    setLoading(false);
  };

  const getStatusBadge = (status: string) => {
    if (status === '승인완료') return 'text-green-400';
    if (status === '거절됨') return 'text-red-400';
    return 'text-indigo-300';
  };

  const filtered = useMemo(() => {
    return rentals.filter(r => {
      const q = searchQuery.toLowerCase();
      const matchQuery = !q || (r.user?.name?.toLowerCase().includes(q) || r.student_id?.includes(q) || r.equipment_codes?.toLowerCase().includes(q));
      const matchStatus = statusFilter === '전체' || r.status === statusFilter;
      return matchQuery && matchStatus;
    });
  }, [rentals, searchQuery, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE));
  const paginated = useMemo(() => filtered.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE), [filtered, currentPage]);
  useEffect(() => setCurrentPage(1), [searchQuery, statusFilter]);

  useEffect(() => {
    const delay = setTimeout(() => {
      const q = searchUserQuery.trim();
      if (q.length < 2) { setSearchResults([]); return; }
      setSearchResults(usersCache.filter(u => u.name.includes(q) || u.student_id.includes(q)).slice(0, 5));
    }, 300);
    return () => clearTimeout(delay);
  }, [searchUserQuery, usersCache]);

  useEffect(() => {
    const delay = setTimeout(() => {
      const q = searchAttendeeQuery.trim();
      if (q.length < 2) { setSearchAttendeeResults([]); return; }
      setSearchAttendeeResults(
        usersCache.filter(u =>
          (u.name.includes(q) || u.student_id.includes(q)) &&
          u.student_id !== formData.student_id &&
          !formAttendees.some((a: any) => a.student_id === u.student_id)
        ).slice(0, 5)
      );
    }, 300);
    return () => clearTimeout(delay);
  }, [searchAttendeeQuery, usersCache, formData.student_id, formAttendees]);

  const openForm = (rental: any = null) => {
    setSearchUserQuery(''); setSearchResults([]);
    setSearchAttendeeQuery(''); setSearchAttendeeResults([]);
    setIsManualRep(false); setManualRepInput('');
    if (rental) {
      setFormData({ id: rental.id, student_id: rental.student_id, equipment_codes: rental.equipment_codes || '', start_date: toDatetimeLocal(rental.start_date), end_date: toDatetimeLocal(rental.end_date), memo: rental.memo || '', status: rental.status || '대기중' });
      setFormRepUser(rental.user);
      const attendees: any[] = [];
      if (rental.team_members) {
        rental.team_members.split(',').forEach((m: string) => {
          const match = m.trim().match(/(.+?)\((.+?)\)/);
          if (match) attendees.push({ name: match[1].trim(), student_id: match[2].trim() });
        });
      }
      setFormAttendees(attendees);
    } else {
      setFormData({ id: null, student_id: '', equipment_codes: '', start_date: '', end_date: '', memo: '', status: '대기중' });
      setFormRepUser(null); setFormAttendees([]);
    }
    setIsFormOpen(true); setSelectedRental(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const repMissing = isManualRep ? !manualRepInput.trim() : !formData.student_id;
    if (repMissing || !formData.equipment_codes.trim() || !formData.start_date || !formData.end_date) {
      setCustomAlert({ show: true, message: '신청자, 기자재, 대여일시는 필수입니다.', type: 'alert' }); return;
    }
    setIsSubmitting(true);
    const membersArray = formAttendees.map((a: any) => `${a.name}(${a.student_id})`);
    const payload = {
      student_id: formData.student_id,
      equipment_codes: formData.equipment_codes.trim(),
      start_date: new Date(formData.start_date).toISOString(),
      end_date: new Date(formData.end_date).toISOString(),
      team_members: membersArray.length > 0 ? membersArray.join(', ') : null,
      memo: formData.memo || null,
      status: formData.status
    };
    if (formData.id) await supabase.from('equipment_rentals').update(payload).eq('id', formData.id);
    else await supabase.from('equipment_rentals').insert([payload]);
    setIsSubmitting(false); setIsFormOpen(false); fetchData();
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('이 예약을 삭제하시겠습니까?')) return;
    await supabase.from('equipment_rentals').delete().eq('id', id);
    setSelectedRental(null); fetchData();
  };

  const handleUpdateStatus = (item: any, newStatus: '승인완료' | '거절됨') => {
    const isApprove = newStatus === '승인완료';
    setCustomAlert({
      show: true, type: 'confirm',
      message: `[${item.equipment_codes || '기자재'}] ${item.user?.name || item.student_id} 님의 예약을 ${isApprove ? '승인' : '거절'}하시겠습니까?`,
      onConfirm: async () => {
        await supabase.from('equipment_rentals').update({ status: newStatus }).eq('id', item.id);
        setSelectedRental(null); fetchData();
        try {
          const targetIds = [item.student_id];
          if (item.team_members) {
            item.team_members.split(',').forEach((m: string) => {
              const match = m.match(/(.+?)\((.+?)\)/);
              if (match && !targetIds.includes(match[2].trim())) targetIds.push(match[2].trim());
            });
          }
          await fetch('/api/send-notification', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: `${isApprove ? '✅' : '❌'} 외부 반출 예약 ${isApprove ? '승인' : '거절'}`,
              body: `[${item.equipment_codes || '기자재'}] 반출 예약이 ${isApprove ? '승인' : '거절'}되었습니다.`,
              targetStudentIds: targetIds
            })
          });
        } catch {}
      }
    });
  };

  const openPenaltyModal = async (item: any) => {
    const rawTargets: any[] = [{ name: item.user?.name || item.student_id, studentId: item.student_id, role: '신청자' }];
    if (item.team_members) {
      item.team_members.split(/[,/]/).forEach((m: string) => {
        const match = m.match(/(.+?)\s*\((.+?)\)/);
        if (match && !rawTargets.some(t => t.studentId === match[2].trim())) rawTargets.push({ name: match[1].trim(), studentId: match[2].trim(), role: '인원' });
      });
    }
    const { data: usersData } = await supabase.from('users').select('student_id, grade, class_name').in('student_id', rawTargets.map(t => t.studentId));
    setPenaltyModal({
      show: true, reason: '', points: 1, isLoading: false,
      targets: rawTargets.map(t => {
        const u = usersData?.find((x: any) => x.student_id === t.studentId);
        return { ...t, deptInfo: u ? (u.grade && u.class_name ? `${u.grade}학년 ${u.class_name}반` : '정보없음') : '미가입' };
      })
    });
  };

  const executePenalty = async () => {
    if (!penaltyModal.reason.trim()) { setCustomAlert({ show: true, message: '패널티 사유를 입력해주세요.', type: 'alert' }); return; }
    setPenaltyModal(prev => ({ ...prev, isLoading: true }));
    const results: any[] = [];
    for (const target of penaltyModal.targets) {
      try {
        const res = await fetch('/api/penalties', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ student_id: target.studentId, points: penaltyModal.points, reason: penaltyModal.reason.trim() }) });
        if (res.ok) { const d = await res.json(); results.push({ name: target.name, studentId: target.studentId, added: penaltyModal.points, total: d.finalPoints }); }
      } catch {}
    }
    setPenaltyModal({ show: false, targets: [], reason: '', points: 1, isLoading: false });
    setPenaltyResultModal({ show: true, results });
  };

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { '전체': rentals.length, '대기중': 0, '승인완료': 0, '거절됨': 0 };
    for (const r of rentals) if (r.status in counts) counts[r.status]++;
    return counts;
  }, [rentals]);

  if (isAuthLoading) return null;

  return (
    <div className="p-4 md:p-8 bg-neutral-950 min-h-dvh text-white font-sans">

      {customAlert.show && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 md:p-8 w-full max-w-sm shadow-2xl flex flex-col items-center text-center">
            <div className="w-12 h-12 bg-neutral-800 border border-neutral-700 rounded-full flex items-center justify-center mb-5">
              <AlertTriangle className="w-6 h-6 text-indigo-400" />
            </div>
            <div className="w-full mb-8 text-sm text-neutral-200 break-keep">{customAlert.message}</div>
            <div className="flex gap-3 w-full">
              {customAlert.type === 'confirm' && <button onClick={() => setCustomAlert({ ...customAlert, show: false })} className="flex-1 py-3 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-neutral-400 font-bold transition">취소</button>}
              <button onClick={() => { if (customAlert.onConfirm) customAlert.onConfirm(); setCustomAlert({ ...customAlert, show: false }); }} className="flex-1 py-3 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white font-bold transition">확인</button>
            </div>
          </div>
        </div>
      )}

      {penaltyModal.show && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-neutral-900 border border-red-500/30 rounded-xl p-6 md:p-8 w-full max-w-md shadow-2xl relative flex flex-col text-left">
            <button onClick={() => setPenaltyModal({ ...penaltyModal, show: false })} aria-label="닫기" className="absolute top-4 right-4 text-neutral-400 hover:text-white"><X className="w-5 h-5"/></button>
            <h3 className="text-xl font-extrabold text-neutral-100 flex items-center gap-2 mb-6 border-b border-neutral-800 pb-4"><AlertTriangle className="w-6 h-6 text-red-500" /> 패널티 부여</h3>
            <div className="space-y-4">
              <div>
                <label className="text-xs font-bold text-neutral-400 mb-2 block">부여 대상 ({penaltyModal.targets.length}명)</label>
                <div className="bg-neutral-950 border border-neutral-800 rounded-lg p-3 flex flex-col gap-2 max-h-40 overflow-y-auto custom-scrollbar">
                  {penaltyModal.targets.map((t, i) => (
                    <div key={i} className="flex justify-between items-center bg-neutral-900 p-2.5 rounded-md border border-neutral-800/50">
                      <div className="flex items-center gap-2">
                        <span className={`text-[10px] font-bold ${t.role === '신청자' ? 'text-indigo-400' : 'text-neutral-400'}`}>{t.role}</span>
                        <span className="text-sm text-neutral-200 font-bold">{t.name} <span className="text-xs text-neutral-500 font-medium">[{t.deptInfo}]</span></span>
                      </div>
                      <span className="text-xs text-neutral-500">{t.studentId}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-xs font-bold text-neutral-400 mb-2 block">부여 점수</label>
                <div className="relative w-32">
                  <input type="number" min="1" max="10" value={penaltyModal.points} onChange={e => setPenaltyModal({...penaltyModal, points: Number(e.target.value)})} className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-4 py-3 text-neutral-200 font-bold focus:outline-none focus:border-red-500/50 transition no-spinner" />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-neutral-500 text-sm pointer-events-none">점</span>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-400 mb-2">패널티 사유</label>
                <textarea value={penaltyModal.reason} onChange={e => setPenaltyModal({...penaltyModal, reason: e.target.value})} placeholder="패널티 부여 사유를 작성해주세요." className="w-full bg-neutral-950 border border-neutral-800 rounded-lg p-4 text-sm text-neutral-200 focus:outline-none focus:border-red-500/50 transition h-28 resize-none custom-scrollbar" />
              </div>
            </div>
            <div className="flex gap-3 w-full mt-6">
              <button onClick={() => setPenaltyModal({ ...penaltyModal, show: false })} className="flex-1 py-3.5 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-neutral-400 font-bold transition">취소</button>
              <button onClick={executePenalty} disabled={penaltyModal.isLoading} className="flex-1 py-3.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold transition disabled:opacity-50 active:scale-[0.97]">{penaltyModal.isLoading ? '부여 중...' : '패널티 부여'}</button>
            </div>
          </div>
        </div>
      )}

      {penaltyResultModal.show && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-neutral-900 border border-emerald-500/30 rounded-xl p-6 md:p-8 w-full max-w-md shadow-2xl flex flex-col text-center">
            <CheckCircle className="w-16 h-16 text-emerald-500 mx-auto mb-4" />
            <h3 className="text-xl font-extrabold text-neutral-100 mb-2">패널티 부여 완료</h3>
            <p className="text-xs text-neutral-400 mb-6 break-keep">필요 시 아래에서 바로 대여/예약 정지를 설정할 수 있습니다.</p>
            <div className="bg-neutral-950 border border-neutral-800 rounded-lg p-3 flex flex-col gap-2 max-h-72 overflow-y-auto custom-scrollbar mb-6 text-left">
              {penaltyResultModal.results.map((res, i) => (
                <div key={i} className="bg-neutral-900 p-2.5 rounded-md border border-neutral-800/50 flex flex-col gap-2">
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-neutral-200 font-bold">{res.name} <span className="text-xs text-neutral-500">({res.studentId})</span></span>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-red-400 font-bold">+{res.added}점</span>
                      <span className="text-xs font-extrabold bg-neutral-800 px-2 py-0.5 rounded text-neutral-300 border border-neutral-700">총 {res.total}점</span>
                    </div>
                  </div>
                  {suspendedUntil[res.studentId] ? (
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-md px-2.5 py-1.5">
                      <CalendarX size={13} /> {suspendedUntil[res.studentId]}까지 대여/예약 정지됨
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <input type="date" value={suspendDates[res.studentId] || ''} min={new Date().toISOString().split('T')[0]} onChange={e => setSuspendDates(prev => ({ ...prev, [res.studentId]: e.target.value }))} className="flex-1 min-w-0 bg-neutral-950 border border-neutral-700 rounded-md px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-rose-500 transition" />
                      <button onClick={() => applySuspend(res.studentId)} disabled={!suspendDates[res.studentId] || suspending[res.studentId]} className="shrink-0 flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold bg-rose-500/10 text-rose-400 border border-rose-500/20 rounded-md hover:bg-rose-500/20 transition disabled:opacity-40">
                        <CalendarX size={13} /> {suspending[res.studentId] ? '적용 중...' : '정지'}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
            <button onClick={() => { setPenaltyResultModal({ show: false, results: [] }); setSuspendDates({}); setSuspending({}); setSuspendedUntil({}); }} className="w-full py-3.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white font-bold transition border border-neutral-700">닫기</button>
          </div>
        </div>
      )}

      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-neutral-800 gap-4">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-neutral-100 flex items-center gap-2">
            <Truck className="w-6 h-6 text-indigo-400" /> 외부 반출 예약 관리
          </h2>
          <p className="text-xs md:text-sm text-neutral-400 mt-1">학생들의 기자재 외부 반출 예약을 관리합니다.</p>
        </div>
        <div className="flex items-center space-x-3 w-full lg:w-auto justify-between lg:justify-end">
          <ResetPushNotificationButton />
          <Link href="/" onClick={() => sessionStorage.setItem("viewAsStudent", "true")} className="px-3 md:px-4 py-2 text-xs md:text-sm font-bold text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 rounded-lg transition shrink-0 flex items-center gap-1.5">
            <GraduationCap className="w-4 h-4" /><span>학생</span>
          </Link>
          <div className="bg-neutral-900 border border-neutral-800 px-3 md:px-4 py-2 rounded-lg flex items-center space-x-3 truncate shadow-sm">
            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getRoleBadge(userInfo?.role || '조교')}`}>{userInfo?.role || '조교'}</span>
            <span className="text-xs md:text-sm font-medium text-neutral-300 truncate">{userInfo ? <>{userInfo.prefix}<span className="font-bold text-neutral-100">{userInfo.name}</span>{userInfo.studentId}</> : '사용자'}</span>
          </div>
          <button onClick={handleLogout} className="px-3 md:px-4 py-2 text-xs md:text-sm font-medium text-neutral-400 hover:text-red-400 rounded-lg hover:bg-neutral-800 transition shrink-0 active:scale-[0.97]">로그아웃</button>
        </div>
      </header>

      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
          <input type="text" placeholder="이름, 학번, 기자재명 검색..." aria-label="이름, 학번, 기자재명 검색" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="w-full bg-neutral-900 border border-neutral-700 rounded-md pl-9 pr-4 py-2 text-sm text-white focus:outline-none focus:border-indigo-400" />
        </div>
        <div className="flex gap-2">
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="bg-neutral-900 border border-neutral-700 rounded-md px-3 py-2 text-sm text-white outline-none focus:border-indigo-400">
            <option value="전체">전체</option>
            <option value="대기중">대기중</option>
            <option value="승인완료">승인완료</option>
            <option value="거절됨">거절됨</option>
          </select>
          <button onClick={() => openForm()} className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white font-bold rounded-md hover:bg-emerald-500 transition shrink-0">
            <Plus size={16} /> 예약 추가
          </button>
        </div>
      </div>

      <div className="flex gap-2 mb-5 flex-wrap">
        {(['전체', '대기중', '승인완료', '거절됨'] as const).map(s => {
          const count = statusCounts[s] ?? 0;
          const color = s === '대기중' ? 'text-amber-400' : s === '승인완료' ? 'text-green-400' : s === '거절됨' ? 'text-red-400' : 'text-neutral-400';
          return <div key={s} className={`text-xs font-bold ${color}`}>{s} {count}건</div>;
        })}
      </div>

      {loading ? (
        <div className="py-12 text-center text-neutral-500">데이터를 불러오는 중입니다...</div>
      ) : paginated.length === 0 ? (
        <div className="py-16 border border-dashed border-neutral-800 rounded-xl text-center text-neutral-500">예약 내역이 없습니다.</div>
      ) : (
        <div className="space-y-3">
          {paginated.map((rental, idx) => (
            <div key={rental.id} onClick={() => setSelectedRental(rental)} className={`border border-neutral-800 rounded-lg p-4 flex flex-col md:flex-row md:items-center gap-3 cursor-pointer hover:border-neutral-600 transition ${idx % 2 === 1 ? 'bg-neutral-950/40' : 'bg-neutral-900'}`}>
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <div className="w-9 h-9 rounded-full bg-neutral-800 flex items-center justify-center shrink-0">
                  <User size={18} className="text-indigo-400" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-neutral-200 text-sm">{rental.user?.name || rental.student_id || '정보없음'}</span>
                    <span className="text-xs text-neutral-500">{rental.user ? `(${rental.student_id})` : '(기타)'}</span>
                  </div>
                  <p className="text-xs text-neutral-400 truncate mt-0.5">{rental.equipment_codes || '기자재 없음'}</p>
                </div>
              </div>
              <div className="flex items-center gap-3 md:ml-auto shrink-0">
                <div className="text-xs text-neutral-400 text-right">
                  <p>{rental.start_date ? formatDateTimeClean(rental.start_date) : '-'}</p>
                  <p>~ {rental.end_date ? formatDateTimeClean(rental.end_date) : '-'}</p>
                </div>
                <span className={`text-[11px] font-bold ${getStatusBadge(rental.status)}`}>{rental.status || '대기중'}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex justify-between items-center p-4 bg-neutral-900 border border-neutral-800 rounded-lg mt-4">
          <span className="text-xs text-neutral-400">총 {filtered.length}건</span>
          <div className="flex items-center gap-4">
            <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} aria-label="이전 페이지" className="p-1.5 rounded bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 transition"><ChevronLeft size={16}/></button>
            <span className="text-sm font-bold">{currentPage} / {totalPages}</span>
            <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} aria-label="다음 페이지" className="p-1.5 rounded bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 transition"><ChevronRight size={16}/></button>
          </div>
        </div>
      )}

      {selectedRental && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-neutral-900 border border-neutral-700 rounded-xl w-full max-w-md shadow-2xl relative" onClick={e => e.stopPropagation()}>
            <div className="bg-neutral-800 p-5 flex justify-between items-center border-b border-neutral-700">
              <h3 className="text-lg font-bold text-white flex items-center gap-2"><FileText className="text-indigo-400 w-5 h-5" /> 예약 상세</h3>
              <button onClick={() => setSelectedRental(null)} aria-label="닫기" className="text-neutral-400 hover:text-white bg-neutral-950 p-1.5 rounded-full"><X size={16}/></button>
            </div>
            <div className="p-6 space-y-4 max-h-[60vh] overflow-y-auto custom-scrollbar">
              <div className="flex items-center gap-4 bg-neutral-950 p-4 rounded-lg border border-neutral-800">
                <div className="w-12 h-12 bg-indigo-400/10 rounded-full flex items-center justify-center text-indigo-400 shrink-0"><User size={24}/></div>
                <div>
                  <div className="text-lg font-bold text-white">{selectedRental.user?.name || selectedRental.student_id || '정보없음'}</div>
                  <div className="text-sm text-neutral-400">{selectedRental.user ? selectedRental.student_id : '기타 (직접입력)'}</div>
                </div>
              </div>
              <div className="space-y-3 text-sm">
                <div className="flex flex-col gap-1 py-2 border-b border-neutral-800">
                  <span className="text-neutral-500">대여 기자재</span>
                  <span className="font-bold text-neutral-200 break-keep">{selectedRental.equipment_codes || '없음'}</span>
                </div>
                <div className="flex flex-col gap-1 py-2 border-b border-neutral-800">
                  <span className="text-neutral-500">대여 기간</span>
                  <span className="text-neutral-300">
                    {selectedRental.start_date ? formatDateTimeClean(selectedRental.start_date) : '-'} ~<br/>
                    {selectedRental.end_date ? formatDateTimeClean(selectedRental.end_date) : '-'}
                  </span>
                </div>
                {selectedRental.team_members && (
                  <div className="flex flex-col gap-1 py-2 border-b border-neutral-800">
                    <span className="text-neutral-500">추가 인원</span>
                    <span className="text-neutral-300 break-keep">{selectedRental.team_members}</span>
                  </div>
                )}
                {selectedRental.memo && (
                  <div className="flex flex-col gap-1 py-2 border-b border-neutral-800">
                    <span className="text-neutral-500">메모 / 사유</span>
                    <span className="text-neutral-300 break-keep whitespace-pre-wrap">{selectedRental.memo}</span>
                  </div>
                )}
                <div className="flex justify-between items-center py-2 border-b border-neutral-800">
                  <span className="text-neutral-500">신청일시</span>
                  <span className="text-neutral-400 text-xs">{formatDateTimeWithSeconds(selectedRental.created_at)}</span>
                </div>
                <div className="flex justify-between items-center py-2">
                  <span className="text-neutral-500">현재 상태</span>
                  <span className={`font-bold text-xs ${getStatusBadge(selectedRental.status)}`}>{selectedRental.status}</span>
                </div>
              </div>
            </div>
            <div className="p-4 bg-neutral-950 border-t border-neutral-800 flex flex-wrap gap-2">
              {selectedRental.status === '대기중' && (
                <>
                  <button onClick={() => handleUpdateStatus(selectedRental, '승인완료')} className="flex-1 py-2.5 bg-emerald-500/10 text-emerald-400 font-bold rounded-md hover:bg-emerald-500/20 transition border border-emerald-500/20 text-sm">승인</button>
                  <button onClick={() => handleUpdateStatus(selectedRental, '거절됨')} className="flex-1 py-2.5 bg-red-500/10 text-red-400 font-bold rounded-md hover:bg-red-500/20 transition border border-red-500/20 text-sm">거절</button>
                </>
              )}
              <button onClick={() => openPenaltyModal(selectedRental)} className="flex-1 py-2.5 bg-red-500/10 text-red-500 font-bold rounded-md hover:bg-red-500/20 transition border border-red-500/20 text-sm flex items-center justify-center gap-1.5">
                <AlertTriangle size={14}/> 패널티
              </button>
              <button onClick={() => openForm(selectedRental)} className="flex-1 py-2.5 bg-neutral-800 text-white font-bold rounded-md hover:bg-neutral-700 transition border border-neutral-700 text-sm flex items-center justify-center gap-1.5">
                <Edit size={14}/> 수정
              </button>
              <button onClick={() => handleDelete(selectedRental.id)} aria-label="삭제" className="py-2.5 px-3 bg-red-500/10 text-red-500 font-bold rounded-md hover:bg-red-500/20 transition border border-red-500/20">
                <Trash2 size={14}/>
              </button>
            </div>
          </div>
        </div>
      )}

      {isFormOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <form onSubmit={handleSave} className="bg-neutral-900 border border-neutral-700 rounded-xl w-full max-w-lg shadow-2xl flex flex-col max-h-[90vh]">
            <div className="bg-neutral-800 p-5 flex justify-between items-center border-b border-neutral-700 shrink-0 rounded-t-xl">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                {formData.id ? <Edit className="text-indigo-400 w-5 h-5"/> : <Plus className="text-indigo-400 w-5 h-5"/>}
                예약 {formData.id ? '수정' : '추가'}
              </h3>
              <button type="button" onClick={() => setIsFormOpen(false)} aria-label="닫기" className="text-neutral-400 hover:text-white bg-neutral-950 p-1.5 rounded-full"><X size={16}/></button>
            </div>
            <div className="p-5 space-y-4 overflow-y-auto custom-scrollbar">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-neutral-400 mb-1.5">반출일시 <span className="text-indigo-400">*</span></label>
                  <input type="datetime-local" value={formData.start_date} onChange={e => setFormData({...formData, start_date: e.target.value})} className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2 text-xs text-white outline-none focus:border-indigo-400" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-neutral-400 mb-1.5">반납일시 <span className="text-indigo-400">*</span></label>
                  <input type="datetime-local" value={formData.end_date} onChange={e => setFormData({...formData, end_date: e.target.value})} className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2 text-xs text-white outline-none focus:border-indigo-400" />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-neutral-400">신청자 <span className="text-indigo-400">*</span></label>
                  <button
                    type="button"
                    onClick={() => {
                      setIsManualRep(!isManualRep);
                      setFormRepUser(null);
                      setFormData({...formData, student_id: ''});
                      setSearchUserQuery(''); setSearchResults([]);
                      setManualRepInput('');
                    }}
                    className="text-xs text-blue-400 hover:text-blue-300 underline transition"
                  >
                    {isManualRep ? '목록에서 검색' : '직접 입력 (기타)'}
                  </button>
                </div>
                {isManualRep ? (
                  <div>
                    <input
                      type="text"
                      value={manualRepInput}
                      onChange={e => {
                        setManualRepInput(e.target.value);
                        setFormData({...formData, student_id: e.target.value});
                      }}
                      placeholder="이름 또는 식별자 입력 (예: 홍길동, 기타)"
                      className="w-full bg-neutral-950 border border-indigo-400/30 rounded-md p-2.5 text-sm text-white outline-none focus:border-indigo-400"
                    />
                    {manualRepInput && (
                      <div className="mt-2 flex items-center gap-2 bg-neutral-950 p-2.5 rounded-md border border-neutral-800">
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-neutral-800 text-neutral-400 border border-neutral-700 shrink-0">기타</span>
                        <span className="text-sm text-indigo-300 font-bold">{manualRepInput}</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="relative">
                    <input type="text" value={searchUserQuery} onChange={e => setSearchUserQuery(e.target.value)} placeholder="이름 또는 학번 검색" className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2.5 text-sm text-white outline-none focus:border-indigo-400" />
                    {searchResults.length > 0 && (
                      <ul className="absolute z-10 w-full mt-1 bg-neutral-900 border border-neutral-700 rounded-lg shadow-xl overflow-hidden">
                        {searchResults.map(u => (
                          <li key={u.student_id} onClick={() => { setFormRepUser(u); setFormData({...formData, student_id: u.student_id}); setSearchUserQuery(''); setSearchResults([]); }} className="px-4 py-2.5 hover:bg-neutral-800 cursor-pointer flex justify-between items-center text-sm transition">
                            <span>{u.name} <span className="text-neutral-500">({u.student_id})</span></span>
                            <Plus size={14} className="text-blue-400" />
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
                {formRepUser && !isManualRep && (
                  <div className="mt-2 flex justify-between items-center bg-neutral-950 p-2.5 rounded-md border border-neutral-800">
                    <span className="text-sm text-indigo-300 font-bold">{formRepUser.name} ({formRepUser.student_id})</span>
                    <button type="button" onClick={() => { setFormRepUser(null); setFormData({...formData, student_id: ''}); }} className="text-red-400 text-xs px-2 py-1 bg-red-500/10 rounded">삭제</button>
                  </div>
                )}
              </div>

              <div className="relative">
                <label className="block text-xs font-bold text-neutral-400 mb-1.5">추가 인원 <span className="text-neutral-500 font-normal">(선택)</span></label>
                <div className="relative">
                  <input
                    type="text"
                    value={searchAttendeeQuery}
                    onChange={e => setSearchAttendeeQuery(e.target.value)}
                    placeholder="이름 또는 학번 검색"
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2.5 text-sm text-white outline-none focus:border-indigo-400"
                  />
                  {searchAttendeeResults.length > 0 && (
                    <ul className="absolute z-10 w-full mt-1 bg-neutral-900 border border-neutral-700 rounded-lg shadow-xl overflow-hidden">
                      {searchAttendeeResults.map(u => (
                        <li key={u.student_id} onClick={() => { setFormAttendees(prev => [...prev, u]); setSearchAttendeeQuery(''); setSearchAttendeeResults([]); }} className="px-4 py-2.5 hover:bg-neutral-800 cursor-pointer flex justify-between items-center text-sm transition">
                          <span>{u.name} <span className="text-neutral-500">({u.student_id})</span></span>
                          <Plus size={14} className="text-blue-400" />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                {formAttendees.length > 0 && (
                  <div className="mt-2 flex flex-col gap-1.5">
                    {formAttendees.map((a: any) => (
                      <div key={a.student_id} className="flex justify-between items-center bg-neutral-950 p-2.5 rounded-md border border-neutral-800">
                        <span className="text-sm text-neutral-300">{a.name} <span className="text-xs text-neutral-500">({a.student_id})</span></span>
                        <button type="button" onClick={() => setFormAttendees(prev => prev.filter((x: any) => x.student_id !== a.student_id))} className="text-red-400 text-xs px-2 py-1 bg-red-500/10 rounded">삭제</button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-400 mb-1.5">반출 기자재 <span className="text-indigo-400">*</span></label>
                <textarea
                  value={formData.equipment_codes}
                  onChange={e => setFormData({...formData, equipment_codes: e.target.value})}
                  placeholder="예: KENKO 노출계 1개, Manfrotto 삼각대 1개"
                  rows={3}
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2.5 text-sm text-white outline-none focus:border-indigo-400 resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-400 mb-1.5">메모 / 사유</label>
                <textarea value={formData.memo} onChange={e => setFormData({...formData, memo: e.target.value})} rows={2} className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2.5 text-sm text-white outline-none focus:border-indigo-400 resize-none" />
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-400 mb-1.5">상태</label>
                <select value={formData.status} onChange={e => setFormData({...formData, status: e.target.value})} className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2.5 text-sm text-white outline-none focus:border-indigo-400">
                  <option value="대기중">대기중</option>
                  <option value="승인완료">승인완료</option>
                  <option value="거절됨">거절됨</option>
                </select>
              </div>
            </div>
            <div className="p-4 bg-neutral-950 border-t border-neutral-800 flex justify-end gap-3 shrink-0 rounded-b-xl">
              <button type="button" onClick={() => setIsFormOpen(false)} className="px-5 py-2.5 text-sm font-bold text-neutral-400 hover:text-white transition">취소</button>
              <button type="submit" disabled={isSubmitting} className={`px-6 py-2.5 text-sm font-bold rounded-md transition disabled:opacity-50 active:scale-[0.97] shadow-lg ${formData.id ? 'bg-indigo-400 text-neutral-950 hover:bg-indigo-300 shadow-indigo-400/20' : 'bg-emerald-600 text-white hover:bg-emerald-500 shadow-emerald-600/20'}`}>
                {isSubmitting ? '처리 중...' : formData.id ? '수정' : '추가'}
              </button>
            </div>
          </form>
        </div>
      )}

    </div>
  );
}
