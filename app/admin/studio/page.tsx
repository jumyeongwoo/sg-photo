"use client";
import React, { useEffect, useState, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import { formatDateTimeClean } from '@/lib/utils';
import { 
  CalendarDays, Search, ChevronLeft, ChevronRight, 
  Clock, User, FileText, Plus, X, Edit, Trash2, Camera, Info, CheckCircle
} from 'lucide-react';

export default function StudioAdmin() {
  const [reservations, setReservations] = useState<any[]>([]);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [usersCache, setUsersCache] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  
  // 검색 및 페이징
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 10;

  // 팝업 상태
  const [selectedRes, setSelectedRes] = useState<any | null>(null); 
  const [isFormOpen, setIsFormOpen] = useState(false); 

  // 폼 상태
  const [formData, setFormData] = useState<any>({
    id: null, schedule_id: '', studio_room: '', student_id: '',
    camera: '', extra_equipment_codes: '', memo: '', status: '승인완료'
  });
  
  // 폼 내장 상태 (학생 검색, 추가 인원 등)
  const [availableRooms, setAvailableRooms] = useState<string[]>([]);
  const [searchUserQuery, setSearchUserQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [repUser, setRepUser] = useState<any>(null); // 대표자
  const [selectedAttendees, setSelectedAttendees] = useState<any[]>([]); // 조원
  const [extModel, setExtModel] = useState(0);
  const [extHair, setExtHair] = useState(0);
  const [extAssistant, setExtAssistant] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const now = new Date();

  // 1. 초기 데이터 및 리얼타임 로드
  useEffect(() => {
    fetchData();

    const resChannel = supabase.channel('admin_realtime_studio_res')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'studio_reservations' }, fetchData)
      .subscribe();
    const schChannel = supabase.channel('admin_realtime_studio_sch')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'studio_schedules' }, fetchData)
      .subscribe();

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
    
    // 예약 데이터에 스케줄과 유저(대표자) 정보 병합 및 최신순 정렬
    const merged = (resReq.data || []).map(r => ({
      ...r,
      schedule: schReq.data?.find(s => s.id === r.schedule_id) || null,
      user: usrReq.data?.find(u => u.student_id === r.student_id) || null
    })).sort((a, b) => {
      const aTime = a.schedule ? new Date(a.schedule.usage_start_time).getTime() : 0;
      const bTime = b.schedule ? new Date(b.schedule.usage_start_time).getTime() : 0;
      return bTime - aTime;
    });

    setReservations(merged);
    setLoading(false);
  };

  // 2. 검색 및 필터링
  const filteredList = useMemo(() => {
    return reservations.filter(r => {
      const q = searchQuery.toLowerCase();
      const schedName = r.schedule?.schedule_name?.toLowerCase() || '';
      const userName = r.user?.name?.toLowerCase() || '';
      const members = r.team_members?.toLowerCase() || '';
      return (
        userName.includes(q) || r.student_id.includes(q) ||
        r.memo?.toLowerCase().includes(q) || schedName.includes(q) || members.includes(q)
      );
    });
  }, [reservations, searchQuery]);

  // 진행 중인 예약 (사용 시작일이 오늘인 승인된 예약)
  const ongoingReservations = useMemo(() => {
    const todayStr = now.toLocaleDateString();
    return reservations.filter(r => {
      if (!r.schedule || r.status !== '승인완료') return false;
      return new Date(r.schedule.usage_start_time).toLocaleDateString() === todayStr;
    });
  }, [reservations, now]);

  const totalPages = Math.max(1, Math.ceil(filteredList.length / ITEMS_PER_PAGE));
  const paginatedList = useMemo(() => filteredList.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE), [filteredList, currentPage]);

  useEffect(() => { setCurrentPage(1); }, [searchQuery]);

  // 3. 폼 제어 (추가/수정 로직)
  const handleOpenForm = (res: any = null) => {
    setSearchUserQuery(''); setSearchResults([]);
    
    if (res) {
      // 수정 모드: 데이터 파싱
      setFormData({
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
      setSelectedAttendees(attendees);
      setExtModel(m); setExtHair(h); setExtAssistant(a);
    } else {
      // 추가 모드
      setFormData({ id: null, schedule_id: '', studio_room: '', student_id: '', camera: '', extra_equipment_codes: '', memo: '', status: '승인완료' });
      setRepUser(null); setSelectedAttendees([]); setExtModel(0); setExtHair(0); setExtAssistant(0);
    }
    setIsFormOpen(true);
    setSelectedRes(null);
  };

  useEffect(() => {
    if (formData.schedule_id) {
      const sched = schedules.find(s => s.id === Number(formData.schedule_id));
      if (sched?.studio_room) setAvailableRooms(String(sched.studio_room).split(',').map(r => r.trim()).filter(r => r.length > 0));
      else setAvailableRooms([]);
    } else { setAvailableRooms([]); }
  }, [formData.schedule_id, schedules]);

  // 폼 내 유저 검색 (대표자 및 조원용)
  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      const q = searchUserQuery.trim();
      if (q.length < 2) { setSearchResults([]); return; }
      const results = usersCache.filter(u => u.name.includes(q) || u.student_id.includes(q));
      setSearchResults(results.slice(0, 5)); // 최대 5명 노출
    }, 300);
    return () => clearTimeout(delayDebounceFn);
  }, [searchUserQuery, usersCache]);

  const handleAddUserToForm = (u: any) => {
    if (!repUser) { setRepUser(u); setFormData({...formData, student_id: u.student_id}); } // 대표자가 없으면 대표자로 추가
    else if (!selectedAttendees.some(a => a.student_id === u.student_id) && u.student_id !== repUser.student_id) {
      setSelectedAttendees([...selectedAttendees, u]); // 조원으로 추가
    }
    setSearchUserQuery(''); setSearchResults([]);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.schedule_id || !formData.studio_room || !formData.student_id) return alert('스케줄, 호실, 대표자는 필수입니다.');
    setIsSubmitting(true);

    const membersArray = selectedAttendees.map(a => `${a.name}(${a.student_id})`);
    if (extModel > 0) membersArray.push(`외부 모델 ${extModel}명`);
    if (extHair > 0) membersArray.push(`외부 헤어메이크업 ${extHair}명`);
    if (extAssistant > 0) membersArray.push(`외부 어시스턴트 ${extAssistant}명`);
    const finalTeamStr = membersArray.join(', ');

    const payload = {
      schedule_id: formData.schedule_id, studio_room: formData.studio_room, student_id: formData.student_id,
      team_members: finalTeamStr, camera: formData.camera, extra_equipment_codes: formData.extra_equipment_codes,
      memo: formData.memo, status: formData.status
    };

    if (formData.id) await supabase.from('studio_reservations').update(payload).eq('id', formData.id);
    else await supabase.from('studio_reservations').insert([payload]);

    setIsSubmitting(false);
    setIsFormOpen(false);
    fetchData();
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('예약을 완전히 삭제하시겠습니까?')) return;
    await supabase.from('studio_reservations').delete().eq('id', id);
    setSelectedRes(null);
    fetchData();
  };

  return (
    <div className="p-4 md:p-8 bg-neutral-950 min-h-screen text-white font-sans">
      
      {/* 1. 상단 헤더 & 검색 */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <CalendarDays className="text-amber-500" /> 스튜디오 예약 관리
        </h1>
        
        <div className="flex w-full md:w-auto gap-3">
          <div className="relative flex-1 md:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
            <input 
              type="text" placeholder="이름, 학번, 내용 검색..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-neutral-900 border border-neutral-700 rounded-lg pl-9 pr-4 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
            />
          </div>
          <button onClick={() => handleOpenForm()} className="flex items-center justify-center gap-2 px-4 py-2 bg-amber-500 text-neutral-950 font-bold rounded-lg hover:bg-amber-400 transition shrink-0">
            <Plus size={16} /> 예약 추가
          </button>
        </div>
      </div>

      {/* 2. 오늘 진행/예정된 예약 */}
      <div className="mb-8">
        <h2 className="text-sm font-bold text-neutral-400 mb-4 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span> 오늘 진행/예정된 예약
        </h2>
        <div className="flex overflow-x-auto gap-4 pb-2 custom-scrollbar">
          {ongoingReservations.length === 0 ? (
            <div className="w-full p-6 bg-neutral-900/50 border border-neutral-800 rounded-xl text-center text-neutral-500 text-sm">오늘 예정된 예약이 없습니다.</div>
          ) : (
            ongoingReservations.map(res => (
              <div key={res.id} onClick={() => setSelectedRes(res)} className="shrink-0 w-80 bg-neutral-900 border border-neutral-700 rounded-xl p-5 hover:border-amber-500/50 cursor-pointer transition shadow-lg relative overflow-hidden group">
                <div className="absolute top-0 left-0 w-1 h-full bg-amber-500"></div>
                <div className="flex justify-between items-start mb-3">
                  <div className="flex flex-col">
                    <span className="text-lg font-bold text-neutral-100">{res.user?.name || '알수없음'}</span>
                    <span className="text-xs text-neutral-500">{res.studio_room} | {res.schedule?.schedule_name}</span>
                  </div>
                  <span className="text-xs bg-green-500/20 text-green-400 px-2 py-1 rounded font-bold border border-green-500/30">승인완료</span>
                </div>
                <div className="space-y-1.5 text-sm text-neutral-400 mt-2 bg-neutral-950 p-3 rounded-lg border border-neutral-800">
                  <p className="flex items-center gap-2"><Clock size={14} className="text-amber-500 shrink-0"/> {formatDateTimeClean(res.schedule?.usage_start_time)}</p>
                  <p className="flex items-center gap-2 truncate"><Camera size={14} className="text-amber-500 shrink-0"/> {res.camera}</p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* 3. 예약 스케줄 목록 */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-sm text-left whitespace-nowrap">
            <thead className="bg-neutral-800 text-neutral-300">
              <tr>
                <th className="p-4">예약 스케줄 (사용 일시)</th>
                <th className="p-4">호실</th>
                <th className="p-4">신청자 (학번)</th>
                <th className="p-4 hidden md:table-cell">사용 카메라</th>
                <th className="p-4 text-center">상태</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800">
              {loading ? (
                <tr><td colSpan={5} className="p-8 text-center text-neutral-500">데이터를 불러오는 중입니다...</td></tr>
              ) : paginatedList.length === 0 ? (
                <tr><td colSpan={5} className="p-8 text-center text-neutral-500">검색 결과가 없습니다.</td></tr>
              ) : (
                paginatedList.map(res => (
                  <tr key={res.id} onClick={() => setSelectedRes(res)} className="hover:bg-neutral-800/50 cursor-pointer transition">
                    <td className="p-4">
                      <div className="font-bold text-neutral-200">{res.schedule?.schedule_name}</div>
                      <div className="text-xs text-neutral-500 mt-1">{formatDateTimeClean(res.schedule?.usage_start_time)} ~ {formatDateTimeClean(res.schedule?.usage_end_time)}</div>
                    </td>
                    <td className="p-4 font-bold text-blue-400">{res.studio_room}</td>
                    <td className="p-4 text-neutral-300">{res.user?.name || '정보없음'} <span className="text-xs text-neutral-500">({res.student_id})</span></td>
                    <td className="p-4 text-neutral-400 hidden md:table-cell truncate max-w-[200px]">{res.camera}</td>
                    <td className="p-4 text-center">
                      <span className={`text-xs px-2.5 py-1 rounded font-bold border ${res.status === '승인완료' ? 'bg-green-500/10 text-green-400 border-green-500/20' : res.status === '거절됨' ? 'bg-red-500/10 text-red-400 border-red-500/20' : 'bg-blue-500/10 text-blue-400 border-blue-500/20'}`}>
                        {res.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        
        {totalPages > 1 && (
          <div className="flex justify-between items-center p-4 bg-neutral-800/50 border-t border-neutral-700">
            <span className="text-xs text-neutral-400 font-medium">총 {filteredList.length}건</span>
            <div className="flex items-center gap-4">
              <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} className="p-1.5 rounded bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 transition"><ChevronLeft size={16} /></button>
              <span className="text-sm font-bold text-neutral-200">{currentPage} <span className="text-neutral-500 font-normal">/ {totalPages}</span></span>
              <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} className="p-1.5 rounded bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 transition"><ChevronRight size={16} /></button>
            </div>
          </div>
        )}
      </div>

      {/* 4. 티켓 스타일 상세 팝업 */}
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
                <div className="flex justify-between items-center py-2 border-b border-neutral-800">
                  <span className="text-neutral-500">추가 인원</span>
                  <span className="font-medium text-neutral-300 text-right max-w-[60%] leading-relaxed">{selectedRes.team_members || '없음'}</span>
                </div>
                <div className="flex flex-col py-2 border-b border-neutral-800 gap-1">
                  <span className="text-neutral-500">카메라 기종</span>
                  <span className="font-bold text-neutral-200">{selectedRes.camera}</span>
                </div>
                <div className="flex flex-col py-2 border-b border-neutral-800 gap-1">
                  <span className="text-neutral-500">추가 기자재 / 메모</span>
                  <span className="font-medium text-neutral-300">{selectedRes.extra_equipment_codes || '없음'} / {selectedRes.memo || '없음'}</span>
                </div>
                <div className="flex justify-between items-center py-2">
                  <span className="text-neutral-500">현재 상태</span>
                  <span className={`font-bold ${selectedRes.status === '승인완료' ? 'text-green-400' : selectedRes.status === '거절됨' ? 'text-red-400' : 'text-blue-400'}`}>{selectedRes.status}</span>
                </div>
              </div>
            </div>

            <div className="p-4 bg-neutral-950 border-t border-neutral-800 flex gap-3">
              <button onClick={() => handleDelete(selectedRes.id)} className="flex-1 py-2.5 bg-red-500/10 text-red-500 font-bold rounded-lg hover:bg-red-500/20 transition flex items-center justify-center gap-2">
                <Trash2 size={16} /> 삭제
              </button>
              <button onClick={() => handleOpenForm(selectedRes)} className="flex-1 py-2.5 bg-neutral-800 text-white font-bold rounded-lg hover:bg-neutral-700 transition flex items-center justify-center gap-2 border border-neutral-700">
                <Edit size={16} /> 수정
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. 예약 폼 팝업 (학생 예약화면 스타일) */}
      {isFormOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <form onSubmit={handleSave} className="bg-neutral-900 border border-neutral-700 rounded-2xl w-full max-w-lg shadow-2xl flex flex-col max-h-[90vh]">
            <div className="bg-neutral-800 p-5 flex justify-between items-center border-b border-neutral-700 shrink-0 rounded-t-2xl">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                {formData.id ? <Edit className="text-amber-500 w-5 h-5"/> : <Plus className="text-amber-500 w-5 h-5"/>}
                스튜디오 예약 {formData.id ? '수정' : '추가'}
              </h3>
              <button type="button" onClick={() => setIsFormOpen(false)} className="text-neutral-400 hover:text-white transition bg-neutral-950 p-1.5 rounded-full"><X size={16} /></button>
            </div>
            
            <div className="p-5 md:p-6 space-y-5 overflow-y-auto custom-scrollbar">
              
              {/* 스케줄 및 호실 */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-neutral-400 mb-1.5">스케줄 선택</label>
                  <select required value={formData.schedule_id} onChange={e => setFormData({...formData, schedule_id: e.target.value})} className="w-full bg-neutral-950 border border-neutral-700 rounded-lg p-2.5 text-sm text-white outline-none focus:border-amber-500">
                    <option value="">스케줄을 선택하세요</option>
                    {schedules.map(s => <option key={s.id} value={s.id}>{s.schedule_name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-neutral-400 mb-1.5">호실 선택</label>
                  <select required value={formData.studio_room} onChange={e => setFormData({...formData, studio_room: e.target.value})} className="w-full bg-neutral-950 border border-neutral-700 rounded-lg p-2.5 text-sm text-white outline-none focus:border-amber-500">
                    <option value="">호실 선택</option>
                    {availableRooms.map(r => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>
              </div>

              {/* 유저 검색 영역 (대표자 및 조원) */}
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

                {/* 선택된 명단 */}
                <div className="space-y-2">
                  <div className="flex justify-between items-center bg-neutral-900 border border-neutral-800 p-2.5 rounded-lg">
                    <span className="text-xs font-bold text-amber-500 w-12 shrink-0">대표자</span>
                    <span className="text-sm font-medium text-gray-200 flex-1">{repUser ? `${repUser.name} (${repUser.student_id})` : '지정안됨'}</span>
                    {repUser && <button type="button" onClick={() => {setRepUser(null); setFormData({...formData, student_id: ''});}} className="text-red-400 hover:text-red-300 text-xs px-2 py-1 bg-red-500/10 rounded">삭제</button>}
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

              {/* 외부 인원 */}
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

              {/* 텍스트 정보 */}
              <div>
                <label className="block text-xs font-bold text-neutral-400 mb-1.5">카메라 기종</label>
                <input required value={formData.camera} onChange={e=>setFormData({...formData, camera: e.target.value})} className="w-full bg-neutral-950 border border-neutral-700 rounded-lg p-2.5 text-sm text-white outline-none focus:border-amber-500" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-neutral-400 mb-1.5">추가 기자재 (선택)</label>
                  <input value={formData.extra_equipment_codes} onChange={e=>setFormData({...formData, extra_equipment_codes: e.target.value})} className="w-full bg-neutral-950 border border-neutral-700 rounded-lg p-2.5 text-sm text-white outline-none focus:border-amber-500" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-neutral-400 mb-1.5">메모 (선택)</label>
                  <input value={formData.memo} onChange={e=>setFormData({...formData, memo: e.target.value})} className="w-full bg-neutral-950 border border-neutral-700 rounded-lg p-2.5 text-sm text-white outline-none focus:border-amber-500" />
                </div>
              </div>

              {/* 관리자 상태 제어 */}
              <div className="pt-2 border-t border-neutral-800">
                <label className="block text-xs font-bold text-amber-500 mb-2">예약 상태 설정 (관리자)</label>
                <div className="flex gap-2">
                  {['대기중', '승인완료', '거절됨'].map(st => (
                    <label key={st} className={`flex-1 flex items-center justify-center gap-2 p-2.5 rounded-lg border cursor-pointer transition ${formData.status === st ? 'bg-amber-500/10 border-amber-500 text-amber-400 font-bold' : 'bg-neutral-950 border-neutral-800 text-neutral-500 hover:border-neutral-600'}`}>
                      <input type="radio" name="status" value={st} checked={formData.status === st} onChange={(e) => setFormData({...formData, status: e.target.value})} className="hidden" />
                      {formData.status === st && <CheckCircle size={14} />} {st}
                    </label>
                  ))}
                </div>
              </div>

            </div>

            <div className="p-4 bg-neutral-950 border-t border-neutral-800 flex justify-end gap-3 rounded-b-2xl shrink-0">
              <button type="button" onClick={() => setIsFormOpen(false)} className="px-5 py-2.5 text-sm font-bold text-neutral-400 hover:text-white transition">취소</button>
              <button type="submit" disabled={isSubmitting} className="px-6 py-2.5 bg-amber-500 text-neutral-950 text-sm font-bold rounded-lg hover:bg-amber-400 transition shadow-lg shadow-amber-500/20 disabled:opacity-50">
                {isSubmitting ? '처리 중...' : formData.id ? '수정 완료' : '예약 추가'}
              </button>
            </div>
          </form>
        </div>
      )}

    </div>
  );
}