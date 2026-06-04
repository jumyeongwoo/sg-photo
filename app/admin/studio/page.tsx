"use client";
import React, { useEffect, useState, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import { formatDateTimeClean } from '@/lib/utils';
import { 
  CalendarDays, Search, ChevronLeft, ChevronRight, 
  Clock, User, FileText, Plus, X, Edit, Trash2, Camera, CalendarPlus, FolderOpen
} from 'lucide-react';

// datetime-local input을 위한 변환 헬퍼
const toDatetimeLocal = (isoStr: string) => {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};

export default function StudioAdmin() {
  const [reservations, setReservations] = useState<any[]>([]);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [usersCache, setUsersCache] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  
  // 검색 및 페이징 (이제 스케줄 기준으로 페이징합니다)
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 5; // 한 페이지당 보여줄 스케줄 수

  // 팝업 상태
  const [selectedRes, setSelectedRes] = useState<any | null>(null); 
  const [isResFormOpen, setIsResFormOpen] = useState(false); 
  const [isSchFormOpen, setIsSchFormOpen] = useState(false);

  // 예약 폼 상태
  const [resFormData, setResFormData] = useState<any>({
    id: null, schedule_id: '', studio_room: '', student_id: '',
    camera: '', extra_equipment_codes: '', memo: '', status: '승인완료'
  });
  
  // 스케줄 폼 상태
  const [schFormData, setSchFormData] = useState<any>({
    id: null, schedule_name: '', apply_start_time: '', apply_end_time: '',
    usage_start_time: '', usage_end_time: '', studio_room: '',
    allowed_grade: '전체', allowed_class: '전체', ignore_penalty: false
  });

  // 예약 폼 내장 상태
  const [availableRooms, setAvailableRooms] = useState<string[]>([]);
  const [searchUserQuery, setSearchUserQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [repUser, setRepUser] = useState<any>(null); 
  const [selectedAttendees, setSelectedAttendees] = useState<any[]>([]); 
  const [extModel, setExtModel] = useState(0);
  const [extHair, setExtHair] = useState(0);
  const [extAssistant, setExtAssistant] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const now = new Date();

  // 1. 초기 데이터 및 리얼타임 로드
  useEffect(() => {
    fetchData();
    const resChannel = supabase.channel('admin_realtime_studio_res').on('postgres_changes', { event: '*', schema: 'public', table: 'studio_reservations' }, fetchData).subscribe();
    const schChannel = supabase.channel('admin_realtime_studio_sch').on('postgres_changes', { event: '*', schema: 'public', table: 'studio_schedules' }, fetchData).subscribe();
    return () => { supabase.removeChannel(resChannel); supabase.removeChannel(schChannel); };
  }, []);

  const fetchData = async () => {
    setLoading(true);
    const [resReq, schReq, usrReq] = await Promise.all([
      supabase.from('studio_reservations').select('*'),
      supabase.from('studio_schedules').select('*').order('usage_start_time', { ascending: false }),
      supabase.from('users').select('name, student_id, grade, class_name')
    ]);
    
    setSchedules(schReq.data || []);
    setUsersCache(usrReq.data || []);
    
    const merged = (resReq.data || []).map(r => ({
      ...r,
      schedule: schReq.data?.find(s => s.id === r.schedule_id) || null,
      user: usrReq.data?.find(u => u.student_id === r.student_id) || null
    }));

    setReservations(merged);
    setLoading(false);
  };

  // 2. 검색 및 그룹화 필터링 로직
  // 현재 시간이 종료 시간보다 이전인 스케줄 (진행 종료가 안된 스케줄)
  const ongoingSchedules = useMemo(() => {
    return schedules.filter(s => new Date(s.usage_end_time).getTime() > now.getTime());
  }, [schedules, now]);

  // 검색어에 매칭되는 스케줄 필터링 (스케줄 이름 또는 해당 스케줄 안의 예약자 이름/학번 일치)
  const filteredSchedules = useMemo(() => {
    return schedules.filter(sch => {
      const q = searchQuery.toLowerCase();
      const matchSchName = sch.schedule_name.toLowerCase().includes(q);
      const hasMatchingRes = reservations.some(r => r.schedule_id === sch.id && 
        (r.user?.name?.toLowerCase().includes(q) || r.student_id.includes(q) || r.team_members?.toLowerCase().includes(q))
      );
      return matchSchName || hasMatchingRes;
    });
  }, [schedules, reservations, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredSchedules.length / ITEMS_PER_PAGE));
  const paginatedSchedules = useMemo(() => filteredSchedules.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE), [filteredSchedules, currentPage]);

  useEffect(() => { setCurrentPage(1); }, [searchQuery]);

  // 3. 스케줄 제어 핸들러
  const handleOpenSchForm = (sch: any = null) => {
    if (sch) {
      setSchFormData({
        id: sch.id, schedule_name: sch.schedule_name,
        apply_start_time: toDatetimeLocal(sch.apply_start_time), apply_end_time: toDatetimeLocal(sch.apply_end_time),
        usage_start_time: toDatetimeLocal(sch.usage_start_time), usage_end_time: toDatetimeLocal(sch.usage_end_time),
        studio_room: sch.studio_room || '', allowed_grade: sch.allowed_grade || '전체', 
        allowed_class: sch.allowed_class || '전체', ignore_penalty: sch.ignore_penalty || false
      });
    } else {
      setSchFormData({
        id: null, schedule_name: '', apply_start_time: '', apply_end_time: '',
        usage_start_time: '', usage_end_time: '', studio_room: 'A호실, B호실, C호실',
        allowed_grade: '전체', allowed_class: '전체', ignore_penalty: false
      });
    }
    setIsSchFormOpen(true);
  };

  const handleSaveSch = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    const payload = {
      schedule_name: schFormData.schedule_name,
      apply_start_time: new Date(schFormData.apply_start_time).toISOString(),
      apply_end_time: new Date(schFormData.apply_end_time).toISOString(),
      usage_start_time: new Date(schFormData.usage_start_time).toISOString(),
      usage_end_time: new Date(schFormData.usage_end_time).toISOString(),
      studio_room: schFormData.studio_room, allowed_grade: schFormData.allowed_grade,
      allowed_class: schFormData.allowed_class, ignore_penalty: schFormData.ignore_penalty
    };

    if (schFormData.id) await supabase.from('studio_schedules').update(payload).eq('id', schFormData.id);
    else await supabase.from('studio_schedules').insert([payload]);

    setIsSubmitting(false); setIsSchFormOpen(false); fetchData();
  };

  const handleDeleteSch = async (id: number) => {
    if (!window.confirm('이 스케줄을 삭제하시겠습니까?\n스케줄에 포함된 모든 예약 내역도 함께 삭제될 수 있습니다.')) return;
    await supabase.from('studio_schedules').delete().eq('id', id);
    fetchData();
  };

  // 4. 예약 제어 핸들러
  const handleOpenResForm = (res: any = null) => {
    setSearchUserQuery(''); setSearchResults([]);
    if (res) {
      setResFormData({
        id: res.id, schedule_id: res.schedule_id, studio_room: res.studio_room, 
        student_id: res.student_id, camera: res.camera || '', 
        extra_equipment_codes: res.extra_equipment_codes || '', memo: res.memo || '', status: res.status
      });
      setRepUser(res.user);
      const attendees: any[] = [];
      let m = 0, h = 0, a = 0;
      if (res.team_members) {
        res.team_members.split(',').map((p:string) => p.trim()).forEach((p:string) => {
          if (p.includes('외부 모델')) m = parseInt(p.replace(/[^0-9]/g, '')) || 0;
          else if (p.includes('외부 헤어메이크업')) h = parseInt(p.replace(/[^0-9]/g, '')) || 0;
          else if (p.includes('외부 어시스턴트')) a = parseInt(p.replace(/[^0-9]/g, '')) || 0;
          else {
            const match = p.match(/(.+)\((.+)\)/);
            if (match) attendees.push({ name: match[1].trim(), student_id: match[2].trim() });
          }
        });
      }
      setSelectedAttendees(attendees); setExtModel(m); setExtHair(h); setExtAssistant(a);
    } else {
      setResFormData({ id: null, schedule_id: '', studio_room: '', student_id: '', camera: '', extra_equipment_codes: '', memo: '', status: '승인완료' });
      setRepUser(null); setSelectedAttendees([]); setExtModel(0); setExtHair(0); setExtAssistant(0);
    }
    setIsResFormOpen(true); setSelectedRes(null);
  };

  useEffect(() => {
    if (resFormData.schedule_id) {
      const sched = schedules.find(s => s.id === Number(resFormData.schedule_id));
      if (sched?.studio_room) setAvailableRooms(String(sched.studio_room).split(',').map(r => r.trim()).filter(r => r.length > 0));
      else setAvailableRooms([]);
    } else { setAvailableRooms([]); }
  }, [resFormData.schedule_id, schedules]);

  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      const q = searchUserQuery.trim();
      if (q.length < 2) { setSearchResults([]); return; }
      const results = usersCache.filter(u => u.name.includes(q) || u.student_id.includes(q));
      setSearchResults(results.slice(0, 5));
    }, 300);
    return () => clearTimeout(delayDebounceFn);
  }, [searchUserQuery, usersCache]);

  const handleAddUserToForm = (u: any) => {
    if (!repUser) { setRepUser(u); setResFormData({...resFormData, student_id: u.student_id}); }
    else if (!selectedAttendees.some(a => a.student_id === u.student_id) && u.student_id !== repUser.student_id) {
      setSelectedAttendees([...selectedAttendees, u]);
    }
    setSearchUserQuery(''); setSearchResults([]);
  };

  const handleSaveRes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resFormData.schedule_id || !resFormData.studio_room || !resFormData.student_id) return alert('스케줄, 호실, 대표자는 필수입니다.');
    setIsSubmitting(true);

    const membersArray = selectedAttendees.map(a => `${a.name}(${a.student_id})`);
    if (extModel > 0) membersArray.push(`외부 모델 ${extModel}명`);
    if (extHair > 0) membersArray.push(`외부 헤어메이크업 ${extHair}명`);
    if (extAssistant > 0) membersArray.push(`외부 어시스턴트 ${extAssistant}명`);

    const payload = {
      schedule_id: resFormData.schedule_id, studio_room: resFormData.studio_room, student_id: resFormData.student_id,
      team_members: membersArray.join(', '), camera: resFormData.camera, extra_equipment_codes: resFormData.extra_equipment_codes,
      memo: resFormData.memo, status: resFormData.status
    };

    if (resFormData.id) await supabase.from('studio_reservations').update(payload).eq('id', resFormData.id);
    else await supabase.from('studio_reservations').insert([payload]);

    setIsSubmitting(false); setIsResFormOpen(false); fetchData();
  };

  const handleDeleteRes = async (id: number) => {
    if (!window.confirm('예약을 완전히 삭제하시겠습니까?')) return;
    await supabase.from('studio_reservations').delete().eq('id', id);
    setSelectedRes(null); fetchData();
  };

  return (
    <div className="p-4 md:p-8 bg-neutral-950 min-h-screen text-white font-sans">
      
      {/* 상단 헤더 & 컨트롤 */}
      <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center mb-8 gap-4 border-b border-neutral-800 pb-6">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <CalendarDays className="text-amber-500" /> 스튜디오 예약 대장
        </h1>
        
        <div className="flex flex-col sm:flex-row w-full xl:w-auto gap-3">
          <div className="relative flex-1 sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
            <input 
              type="text" placeholder="스케줄, 이름, 학번 검색..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-neutral-900 border border-neutral-700 rounded-lg pl-9 pr-4 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
            />
          </div>
          <div className="flex gap-2">
            <button onClick={() => handleOpenSchForm()} className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white font-bold rounded-lg hover:bg-blue-500 transition shrink-0">
              <CalendarPlus size={16} /> 스케줄 생성
            </button>
            <button onClick={() => handleOpenResForm()} className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 bg-amber-500 text-neutral-950 font-bold rounded-lg hover:bg-amber-400 transition shrink-0">
              <Plus size={16} /> 예약 수동추가
            </button>
          </div>
        </div>
      </div>

      {/* 진행 중인 스케줄 요약 (카드) */}
      <div className="mb-10">
        <h2 className="text-sm font-bold text-neutral-400 mb-4 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span> 진행 종료 전 스케줄 현황
        </h2>
        <div className="flex overflow-x-auto gap-4 pb-2 custom-scrollbar">
          {ongoingSchedules.length === 0 ? (
            <div className="w-full p-6 bg-neutral-900/50 border border-neutral-800 rounded-xl text-center text-neutral-500 text-sm">진행 중인 스케줄이 없습니다.</div>
          ) : (
            ongoingSchedules.map(sch => {
              const rCount = reservations.filter(r => r.schedule_id === sch.id).length;
              return (
                <div key={sch.id} className="shrink-0 w-72 bg-neutral-900 border border-neutral-700 rounded-xl p-5 shadow-lg relative overflow-hidden group">
                  <div className="absolute top-0 left-0 w-1 h-full bg-green-500"></div>
                  <h3 className="text-lg font-bold text-neutral-100 mb-1 truncate">{sch.schedule_name}</h3>
                  <div className="space-y-1 text-xs text-neutral-400 mb-3">
                    <p>사용: {formatDateTimeClean(sch.usage_start_time)} ~ {formatDateTimeClean(sch.usage_end_time)}</p>
                    <p>호실: {sch.studio_room}</p>
                  </div>
                  <div className="bg-neutral-950 rounded-lg p-2 text-center border border-neutral-800 text-sm font-bold text-amber-500">
                    현재 {rCount}팀 예약됨
                  </div>
                </div>
              )
            })
          )}
        </div>
      </div>

      {/* 그룹화된 스케줄 및 예약 목록 */}
      <div className="space-y-8">
        <h2 className="text-sm font-bold text-neutral-400 flex items-center gap-2">
          <FolderOpen className="w-4 h-4" /> 예약 대장 목록 (스케줄 단위)
        </h2>
        
        {loading ? (
          <div className="p-12 text-center text-neutral-500">데이터를 불러오는 중입니다...</div>
        ) : paginatedSchedules.length === 0 ? (
          <div className="p-12 border border-dashed border-neutral-800 rounded-2xl text-center text-neutral-500">스케줄 내역이 없습니다.</div>
        ) : (
          paginatedSchedules.map(sch => {
            const schReservations = reservations.filter(r => r.schedule_id === sch.id);
            return (
              <div key={sch.id} className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden shadow-xl">
                {/* 스케줄 헤더 영역 */}
                <div className="bg-neutral-800 p-4 border-b border-neutral-700 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className="font-bold text-lg text-white">{sch.schedule_name}</h3>
                      <span className="text-[10px] bg-neutral-700 text-neutral-300 px-2 py-0.5 rounded font-medium border border-neutral-600">
                        {sch.ignore_penalty ? '패널티 무시' : `대상: ${sch.allowed_grade} / ${sch.allowed_class}`}
                      </span>
                    </div>
                    <div className="text-xs text-neutral-400 flex flex-col sm:flex-row gap-1 sm:gap-4">
                      <span><span className="text-neutral-500">신청:</span> {formatDateTimeClean(sch.apply_start_time)} ~ {formatDateTimeClean(sch.apply_end_time)}</span>
                      <span><span className="text-neutral-500">사용:</span> {formatDateTimeClean(sch.usage_start_time)} ~ {formatDateTimeClean(sch.usage_end_time)}</span>
                    </div>
                  </div>
                  <div className="flex gap-2 w-full md:w-auto">
                    <button onClick={() => handleOpenSchForm(sch)} className="flex-1 md:flex-none px-3 py-1.5 text-xs font-bold bg-neutral-700 hover:bg-neutral-600 text-white rounded transition border border-neutral-600">스케줄 수정</button>
                    <button onClick={() => handleDeleteSch(sch.id)} className="flex-1 md:flex-none px-3 py-1.5 text-xs font-bold bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded transition border border-red-500/20">스케줄 삭제</button>
                  </div>
                </div>

                {/* 해당 스케줄의 예약 목록 테이블 */}
                <div className="overflow-x-auto custom-scrollbar">
                  <table className="w-full text-sm text-left whitespace-nowrap">
                    <thead className="bg-neutral-900 text-neutral-400 border-b border-neutral-800 text-xs">
                      <tr>
                        <th className="p-3 pl-4">호실</th>
                        <th className="p-3">신청자 (학번)</th>
                        <th className="p-3">사용 카메라</th>
                        <th className="p-3">상태</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-800/50">
                      {schReservations.length === 0 ? (
                        <tr><td colSpan={4} className="p-6 text-center text-neutral-600 text-xs">등록된 예약이 없습니다.</td></tr>
                      ) : (
                        schReservations.map(res => (
                          <tr key={res.id} onClick={() => setSelectedRes(res)} className="hover:bg-neutral-800/50 cursor-pointer transition">
                            <td className="p-3 pl-4 font-bold text-blue-400 text-xs">{res.studio_room}</td>
                            <td className="p-3 text-neutral-300">{res.user?.name || '정보없음'} <span className="text-xs text-neutral-500">({res.student_id})</span></td>
                            <td className="p-3 text-neutral-400 truncate max-w-[200px] text-xs">{res.camera}</td>
                            <td className="p-3">
                              <span className={`text-[11px] px-2 py-1 rounded font-bold border ${res.status === '승인완료' ? 'bg-green-500/10 text-green-400 border-green-500/20' : res.status === '거절됨' ? 'bg-red-500/10 text-red-400 border-red-500/20' : 'bg-blue-500/10 text-blue-400 border-blue-500/20'}`}>
                                {res.status}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })
        )}

        {/* 하단 페이징 (스케줄 단위) */}
        {totalPages > 1 && (
          <div className="flex justify-between items-center p-4 bg-neutral-900 border border-neutral-800 rounded-xl">
            <span className="text-xs text-neutral-400 font-medium">총 {filteredSchedules.length}개의 스케줄</span>
            <div className="flex items-center gap-4">
              <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} className="p-1.5 rounded bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 transition"><ChevronLeft size={16} /></button>
              <span className="text-sm font-bold text-neutral-200">{currentPage} <span className="text-neutral-500 font-normal">/ {totalPages}</span></span>
              <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} className="p-1.5 rounded bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 transition"><ChevronRight size={16} /></button>
            </div>
          </div>
        )}
      </div>

      {/* ---------------- 모달: 예약 상세 내역 (추가기자재/메모 분리) ---------------- */}
      {selectedRes && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setSelectedRes(null)}>
          <div className="bg-neutral-900 border border-neutral-700 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl relative" onClick={e => e.stopPropagation()}>
            <div className="bg-neutral-800 p-5 flex justify-between items-center border-b border-neutral-700">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <FileText className="text-amber-500 w-5 h-5" /> 예약 상세 정보
              </h3>
              <button onClick={() => setSelectedRes(null)} className="text-neutral-400 hover:text-white transition bg-neutral-950 p-1.5 rounded-full"><X size={16} /></button>
            </div>
            
            <div className="p-6 space-y-5 max-h-[70vh] overflow-y-auto custom-scrollbar">
              <div className="flex items-center gap-4 bg-neutral-950 p-4 rounded-xl border border-neutral-800">
                <div className="w-12 h-12 bg-amber-500/10 rounded-full flex items-center justify-center text-amber-500 shrink-0"><User size={24} /></div>
                <div>
                  <div className="text-lg font-bold text-white">{selectedRes.user?.name}</div>
                  <div className="text-sm text-neutral-400">{selectedRes.student_id}</div>
                </div>
              </div>

              <div className="space-y-3 text-sm">
                <div className="flex flex-col py-2 border-b border-neutral-800">
                  <span className="text-neutral-500 mb-1">스케줄 및 호실</span>
                  <span className="font-bold text-neutral-200">[{selectedRes.studio_room}] {selectedRes.schedule?.schedule_name}</span>
                </div>
                <div className="flex flex-col py-2 border-b border-neutral-800">
                  <span className="text-neutral-500 mb-1">사용 일시</span>
                  <span className="font-medium text-neutral-300">
                    {formatDateTimeClean(selectedRes.schedule?.usage_start_time)} ~ {formatDateTimeClean(selectedRes.schedule?.usage_end_time)}
                  </span>
                </div>
                <div className="flex justify-between items-start py-2 border-b border-neutral-800">
                  <span className="text-neutral-500 shrink-0">추가 인원</span>
                  <span className="font-medium text-neutral-300 text-right max-w-[60%] leading-relaxed">{selectedRes.team_members || '없음'}</span>
                </div>
                <div className="flex flex-col py-2 border-b border-neutral-800 gap-1">
                  <span className="text-neutral-500">카메라 기종</span>
                  <span className="font-bold text-neutral-200">{selectedRes.camera}</span>
                </div>
                
                {/* 🔥 추가 기자재와 메모 영역을 완벽히 분리했습니다. */}
                <div className="flex flex-col py-2 border-b border-neutral-800 gap-1 bg-neutral-950/50 p-3 rounded-lg">
                  <span className="text-xs font-bold text-amber-500">추가 대여 기자재</span>
                  <span className="font-medium text-neutral-200">{selectedRes.extra_equipment_codes || '없음'}</span>
                </div>
                <div className="flex flex-col py-2 border-b border-neutral-800 gap-1 bg-neutral-950/50 p-3 rounded-lg">
                  <span className="text-xs font-bold text-blue-400">전달 메모</span>
                  <span className="font-medium text-neutral-200">{selectedRes.memo || '없음'}</span>
                </div>

                <div className="flex justify-between items-center py-2">
                  <span className="text-neutral-500">현재 상태</span>
                  <span className={`font-bold ${selectedRes.status === '승인완료' ? 'text-green-400' : selectedRes.status === '거절됨' ? 'text-red-400' : 'text-blue-400'}`}>{selectedRes.status}</span>
                </div>
              </div>
            </div>

            <div className="p-4 bg-neutral-950 border-t border-neutral-800 flex gap-3">
              <button onClick={() => handleDeleteRes(selectedRes.id)} className="flex-1 py-2.5 bg-red-500/10 text-red-500 font-bold rounded-lg hover:bg-red-500/20 transition flex items-center justify-center gap-2">
                <Trash2 size={16} /> 삭제
              </button>
              <button onClick={() => handleOpenResForm(selectedRes)} className="flex-1 py-2.5 bg-neutral-800 text-white font-bold rounded-lg hover:bg-neutral-700 transition flex items-center justify-center gap-2 border border-neutral-700">
                <Edit size={16} /> 수정
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- 모달: 예약 추가/수정 폼 ---------------- */}
      {isResFormOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <form onSubmit={handleSaveRes} className="bg-neutral-900 border border-neutral-700 rounded-2xl w-full max-w-lg shadow-2xl flex flex-col max-h-[90vh]">
            <div className="bg-neutral-800 p-5 flex justify-between items-center border-b border-neutral-700 shrink-0 rounded-t-2xl">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                {resFormData.id ? <Edit className="text-amber-500 w-5 h-5"/> : <Plus className="text-amber-500 w-5 h-5"/>}
                예약 {resFormData.id ? '수정' : '수동 추가'}
              </h3>
              <button type="button" onClick={() => setIsResFormOpen(false)} className="text-neutral-400 hover:text-white transition bg-neutral-950 p-1.5 rounded-full"><X size={16} /></button>
            </div>
            
            <div className="p-5 md:p-6 space-y-5 overflow-y-auto custom-scrollbar">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-neutral-400 mb-1.5">스케줄 선택</label>
                  <select required value={resFormData.schedule_id} onChange={e => setResFormData({...resFormData, schedule_id: e.target.value})} className="w-full bg-neutral-950 border border-neutral-700 rounded-lg p-2.5 text-sm text-white outline-none focus:border-amber-500">
                    <option value="">스케줄을 선택하세요</option>
                    {schedules.map(s => <option key={s.id} value={s.id}>{s.schedule_name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-neutral-400 mb-1.5">호실 선택</label>
                  <select required value={resFormData.studio_room} onChange={e => setResFormData({...resFormData, studio_room: e.target.value})} className="w-full bg-neutral-950 border border-neutral-700 rounded-lg p-2.5 text-sm text-white outline-none focus:border-amber-500">
                    <option value="">호실 선택</option>
                    {availableRooms.map(r => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>
              </div>

              <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-xl space-y-4">
                <div className="relative z-20">
                  <label className="block text-xs font-bold text-neutral-400 mb-1.5 flex items-center justify-between">
                    <span>이름/학번 검색 추가</span>
                    {!repUser && <span className="text-amber-500 text-[10px]">최초 선택시 대표자로 지정</span>}
                  </label>
                  <input type="text" value={searchUserQuery} onChange={e => setSearchUserQuery(e.target.value)} placeholder="검색어 입력 후 아래에서 선택" className="w-full bg-neutral-900 border border-neutral-700 rounded-lg p-2.5 text-sm text-white outline-none focus:border-amber-500" />
                  {searchResults.length > 0 && (
                    <ul className="absolute w-full mt-1 bg-[#1E1F22] border border-[#333538] rounded-xl shadow-xl overflow-hidden">
                      {searchResults.map(u => (
                        <li key={u.student_id} onClick={() => handleAddUserToForm(u)} className="px-4 py-2.5 hover:bg-[#282A2C] border-b border-[#333538]/50 cursor-pointer flex justify-between items-center text-sm transition">
                          <span>{u.name} <span className="text-neutral-500">({u.student_id})</span></span>
                          <Plus size={14} className="text-blue-400" />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between items-center bg-neutral-900 border border-neutral-800 p-2.5 rounded-lg">
                    <span className="text-xs font-bold text-amber-500 w-12 shrink-0">대표자</span>
                    <span className="text-sm font-medium text-gray-200 flex-1">{repUser ? `${repUser.name} (${repUser.student_id})` : '지정안됨'}</span>
                    {repUser && <button type="button" onClick={() => {setRepUser(null); setResFormData({...resFormData, student_id: ''});}} className="text-red-400 hover:text-red-300 text-xs px-2 py-1 bg-red-500/10 rounded">삭제</button>}
                  </div>
                  {selectedAttendees.map(a => (
                    <div key={a.student_id} className="flex justify-between items-center bg-neutral-900 border border-neutral-800 p-2.5 rounded-lg">
                      <span className="text-xs font-bold text-gray-500 w-12 shrink-0">조원</span>
                      <span className="text-sm text-gray-300 flex-1">{a.name} ({a.student_id})</span>
                      <button type="button" onClick={() => setSelectedAttendees(prev => prev.filter(x => x.student_id !== a.student_id))} className="text-red-400 hover:text-red-300 text-xs px-2 py-1 bg-red-500/10 rounded">삭제</button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {[ { label: '외부 모델', val: extModel, set: setExtModel }, { label: '외부 헤어', val: extHair, set: setExtHair }, { label: '외부 어시', val: extAssistant, set: setExtAssistant } ].map(item => (
                  <div key={item.label} className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 flex flex-col items-center gap-2">
                    <span className="text-[10px] text-neutral-400 text-center">{item.label}</span>
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => item.set(p => Math.max(0, p - 1))} className="w-6 h-6 bg-neutral-800 rounded flex items-center justify-center text-sm">-</button>
                      <span className="text-sm w-4 text-center font-bold text-gray-200">{item.val}</span>
                      <button type="button" onClick={() => item.set(p => p + 1)} className="w-6 h-6 bg-neutral-800 rounded flex items-center justify-center text-sm">+</button>
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-400 mb-1.5">카메라 기종</label>
                <input required value={resFormData.camera} onChange={e=>setResFormData({...resFormData, camera: e.target.value})} className="w-full bg-neutral-950 border border-neutral-700 rounded-lg p-2.5 text-sm text-white outline-none focus:border-amber-500" />
              </div>
              <div className="grid grid-cols-1 gap-4 border-t border-neutral-800 pt-4">
                <div>
                  <label className="block text-xs font-bold text-amber-500 mb-1.5">추가 대여 기자재</label>
                  <input value={resFormData.extra_equipment_codes} onChange={e=>setResFormData({...resFormData, extra_equipment_codes: e.target.value})} placeholder="예: 삼각대 1개" className="w-full bg-neutral-950 border border-neutral-700 rounded-lg p-2.5 text-sm text-white outline-none focus:border-amber-500" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-blue-400 mb-1.5">전달 메모</label>
                  <input value={resFormData.memo} onChange={e=>setResFormData({...resFormData, memo: e.target.value})} placeholder="특이사항 메모" className="w-full bg-neutral-950 border border-neutral-700 rounded-lg p-2.5 text-sm text-white outline-none focus:border-amber-500" />
                </div>
              </div>
              <div className="pt-2 border-t border-neutral-800">
                <label className="block text-xs font-bold text-neutral-400 mb-2">예약 상태 설정</label>
                <select value={resFormData.status} onChange={e=>setResFormData({...resFormData, status: e.target.value})} className="w-full bg-neutral-950 border border-neutral-700 rounded-lg p-2.5 text-sm text-white outline-none focus:border-amber-500">
                  <option value="대기중">대기중</option>
                  <option value="승인완료">승인완료</option>
                  <option value="거절됨">거절됨</option>
                </select>
              </div>
            </div>

            <div className="p-4 bg-neutral-950 border-t border-neutral-800 flex justify-end gap-3 rounded-b-2xl shrink-0">
              <button type="button" onClick={() => setIsResFormOpen(false)} className="px-5 py-2.5 text-sm font-bold text-neutral-400 hover:text-white transition">취소</button>
              <button type="submit" disabled={isSubmitting} className="px-6 py-2.5 bg-amber-500 text-neutral-950 text-sm font-bold rounded-lg hover:bg-amber-400 transition shadow-lg shadow-amber-500/20 disabled:opacity-50">
                {isSubmitting ? '처리 중...' : resFormData.id ? '예약 수정' : '예약 추가'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ---------------- 모달: 스케줄 추가/수정 폼 ---------------- */}
      {isSchFormOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <form onSubmit={handleSaveSch} className="bg-neutral-900 border border-neutral-700 rounded-2xl w-full max-w-lg shadow-2xl flex flex-col max-h-[90vh]">
            <div className="bg-neutral-800 p-5 flex justify-between items-center border-b border-neutral-700 shrink-0 rounded-t-2xl">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <CalendarPlus className="text-blue-500 w-5 h-5"/>
                스케줄 {schFormData.id ? '수정' : '생성'}
              </h3>
              <button type="button" onClick={() => setIsSchFormOpen(false)} className="text-neutral-400 hover:text-white transition bg-neutral-950 p-1.5 rounded-full"><X size={16} /></button>
            </div>
            
            <div className="p-5 md:p-6 space-y-5 overflow-y-auto custom-scrollbar">
              <div>
                <label className="block text-xs font-bold text-neutral-400 mb-1.5">스케줄 이름 <span className="text-amber-500">*</span></label>
                <input required value={schFormData.schedule_name} onChange={e=>setSchFormData({...schFormData, schedule_name: e.target.value})} placeholder="예: [1학년] 조명실습 기말과제" className="w-full bg-neutral-950 border border-neutral-700 rounded-lg p-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>

              <div className="grid grid-cols-2 gap-4 p-4 bg-neutral-950 border border-neutral-800 rounded-xl">
                <div>
                  <label className="block text-xs font-bold text-neutral-400 mb-1.5">예약 신청 시작 <span className="text-amber-500">*</span></label>
                  <input type="datetime-local" required value={schFormData.apply_start_time} onChange={e=>setSchFormData({...schFormData, apply_start_time: e.target.value})} className="w-full bg-neutral-900 border border-neutral-700 rounded-lg p-2 text-xs text-white outline-none focus:border-blue-500" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-neutral-400 mb-1.5">예약 신청 마감 <span className="text-amber-500">*</span></label>
                  <input type="datetime-local" required value={schFormData.apply_end_time} onChange={e=>setSchFormData({...schFormData, apply_end_time: e.target.value})} className="w-full bg-neutral-900 border border-neutral-700 rounded-lg p-2 text-xs text-white outline-none focus:border-blue-500" />
                </div>
                <div className="col-span-2 border-t border-neutral-800 my-1"></div>
                <div>
                  <label className="block text-xs font-bold text-blue-400 mb-1.5">실제 스튜디오 사용 시작 <span className="text-amber-500">*</span></label>
                  <input type="datetime-local" required value={schFormData.usage_start_time} onChange={e=>setSchFormData({...schFormData, usage_start_time: e.target.value})} className="w-full bg-neutral-900 border border-neutral-700 rounded-lg p-2 text-xs text-white outline-none focus:border-blue-500" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-blue-400 mb-1.5">실제 스튜디오 사용 종료 <span className="text-amber-500">*</span></label>
                  <input type="datetime-local" required value={schFormData.usage_end_time} onChange={e=>setSchFormData({...schFormData, usage_end_time: e.target.value})} className="w-full bg-neutral-900 border border-neutral-700 rounded-lg p-2 text-xs text-white outline-none focus:border-blue-500" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-400 mb-1.5">이용 가능 호실 <span className="text-amber-500">*</span></label>
                <input required value={schFormData.studio_room} onChange={e=>setSchFormData({...schFormData, studio_room: e.target.value})} placeholder="쉼표로 구분 (예: A호실, B호실, C호실)" className="w-full bg-neutral-950 border border-neutral-700 rounded-lg p-2.5 text-sm text-white outline-none focus:border-blue-500" />
                <p className="text-[10px] text-neutral-500 mt-1">이곳에 적힌 호실 수만큼 학생들이 예약을 선점할 수 있습니다.</p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-neutral-400 mb-1.5">허용 학년</label>
                  <select value={schFormData.allowed_grade} onChange={e=>setSchFormData({...schFormData, allowed_grade: e.target.value})} className="w-full bg-neutral-950 border border-neutral-700 rounded-lg p-2.5 text-sm text-white outline-none focus:border-blue-500">
                    <option value="전체">전체</option>
                    <option value="1">1학년</option>
                    <option value="2">2학년</option>
                    <option value="3">3학년</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-neutral-400 mb-1.5">허용 반</label>
                  <input value={schFormData.allowed_class} onChange={e=>setSchFormData({...schFormData, allowed_class: e.target.value})} placeholder="예: 전체 또는 A, B" className="w-full bg-neutral-950 border border-neutral-700 rounded-lg p-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
              </div>

              <label className="flex items-center gap-3 p-3 bg-neutral-950 border border-neutral-800 rounded-xl cursor-pointer">
                <input type="checkbox" checked={schFormData.ignore_penalty} onChange={e=>setSchFormData({...schFormData, ignore_penalty: e.target.checked})} className="w-4 h-4 accent-blue-500 bg-neutral-900 border-neutral-700 rounded" />
                <span className="text-sm font-bold text-neutral-300">패널티 무시 여부 (체크 시 패널티 학생도 예약 가능)</span>
              </label>

            </div>

            <div className="p-4 bg-neutral-950 border-t border-neutral-800 flex justify-end gap-3 rounded-b-2xl shrink-0">
              <button type="button" onClick={() => setIsSchFormOpen(false)} className="px-5 py-2.5 text-sm font-bold text-neutral-400 hover:text-white transition">취소</button>
              <button type="submit" disabled={isSubmitting} className="px-6 py-2.5 bg-blue-600 text-white text-sm font-bold rounded-lg hover:bg-blue-500 transition shadow-lg shadow-blue-500/20 disabled:opacity-50">
                {isSubmitting ? '처리 중...' : schFormData.id ? '스케줄 수정' : '스케줄 생성'}
              </button>
            </div>
          </form>
        </div>
      )}

    </div>
  );
}