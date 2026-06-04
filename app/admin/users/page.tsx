"use client";
import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { 
  Users, Search, ChevronLeft, ChevronRight, UserPlus, 
  ShieldAlert, Shield, ShieldCheck, Trash2, Edit, X,
  GraduationCap, AlertTriangle, CalendarX, CheckCircle, HelpCircle,
  Filter
} from 'lucide-react';

export default function UsersManager() {
  const [userInfo, setUserInfo] = useState<any>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);

  const [usersList, setUsersList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  
  // 필터 및 검색 상태
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGrade, setSelectedGrade] = useState('전체');
  const [selectedClass, setSelectedClass] = useState('전체');
  const [selectedRole, setSelectedRole] = useState('전체');
  
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 10;

  // 확인 팝업 상태
  const [confirmAlert, setConfirmAlert] = useState<{ show: boolean, title: string, message: React.ReactNode | string, onConfirm: () => void, isDanger?: boolean }>({ show: false, title: '', message: '', onConfirm: () => {} });

  // 작업 모달 상태
  const [actionModal, setActionModal] = useState<{ show: boolean, type: 'add' | 'role' | 'penalty' | 'suspend', user?: any }>({ show: false, type: 'add' });

  // 폼 상태들 (C반, 근로 제거 적용)
  const [addUserForm, setAddUserForm] = useState({ name: '', student_id: '', email: '', grade: '1', class_name: 'A', role: '학생' });
  const [roleForm, setRoleForm] = useState('학생');
  const [penaltyForm, setPenaltyForm] = useState({ points: 0, action: 'add' }); 
  const [suspendForm, setSuspendForm] = useState(''); 

  // 1. 세션 및 권한 체크
  useEffect(() => {
    const validateSessionAndFetchData = async (currentSession: any) => {
      if (!currentSession) return window.location.href = '/';
      const userEmail = currentSession.user.email;
      const { data: userData, error } = await supabase.from('users').select('*').eq('email', userEmail).single();

      if (error || !userData) { await supabase.auth.signOut(); window.location.href = '/'; return; }
      if (userData.role !== '조교' && userData.role !== '근로학생') { window.location.href = '/'; return; }
      
      setUserInfo({ prefix: userData.class_name ? `[${userData.grade}학년/${userData.class_name}반] ` : `[${userData.grade}] `, name: userData.name || '사용자', studentId: ` (${userData.student_id || ''})`, role: userData.role || '조교' });
      setIsAuthLoading(false);
    };
    supabase.auth.getSession().then(({ data: { session } }) => { validateSessionAndFetchData(session); });
  }, []);

  const handleLogout = async () => { await supabase.auth.signOut(); window.location.href = '/'; };
  const getRoleBadge = (role: string) => { switch (role) { case '조교': return "bg-red-500/10 text-red-400 border-red-500/20"; case '근로학생': return "bg-blue-500/10 text-blue-400 border-blue-500/20"; default: return "bg-green-500/10 text-green-400 border-green-500/20"; } };

  // 2. 데이터 로드 (🔥 created_at 에러 수정 및 student_id 정렬)
  useEffect(() => {
    fetchUsers();
    const channel = supabase.channel('realtime_users').on('postgres_changes', { event: '*', schema: 'public', table: 'users' }, fetchUsers).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  const fetchUsers = async () => {
    setLoading(true);
    // created_at 컬럼이 없으므로 student_id(학번) 기준으로 정렬하도록 수정
    const { data, error } = await supabase.from('users').select('*').order('student_id', { ascending: true });
    if (error) console.error("데이터 로드 오류:", error);
    setUsersList(data || []);
    setLoading(false);
  };

  // 3. 검색 및 다중 필터링 적용
  const filteredUsers = useMemo(() => {
    return usersList.filter(u => {
      const matchGrade = selectedGrade === '전체' || String(u.grade) === selectedGrade;
      const matchClass = selectedClass === '전체' || u.class_name === selectedClass;
      const matchRole = selectedRole === '전체' || (u.role || '학생') === selectedRole;
      
      const q = searchQuery.toLowerCase();
      const matchSearch = q === '' || (u.name?.toLowerCase().includes(q) || u.student_id?.includes(q) || u.email?.toLowerCase().includes(q));

      return matchGrade && matchClass && matchRole && matchSearch;
    });
  }, [usersList, searchQuery, selectedGrade, selectedClass, selectedRole]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / ITEMS_PER_PAGE));
  const paginatedUsers = useMemo(() => filteredUsers.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE), [filteredUsers, currentPage]);

  useEffect(() => { setCurrentPage(1); }, [searchQuery, selectedGrade, selectedClass, selectedRole]);

  // 4. 액션 핸들러 (🔥 모든 업데이트/삭제 시 기준을 user.id에서 user.student_id로 변경)
  const openModal = (type: 'add' | 'role' | 'penalty' | 'suspend', user: any = null) => {
    if (type === 'role' && userInfo?.role !== '조교') {
      alert('권한 변경은 조교만 가능합니다.');
      return;
    }
    if (user) {
      if (type === 'role') setRoleForm(user.role || '학생');
      if (type === 'penalty') setPenaltyForm({ points: 1, action: 'add' });
      if (type === 'suspend') setSuspendForm(user.penalty_end_date ? new Date(user.penalty_end_date).toISOString().split('T')[0] : '');
    } else {
      setAddUserForm({ name: '', student_id: '', email: '', grade: '1', class_name: 'A', role: '학생' });
    }
    setActionModal({ show: true, type, user });
  };

  const handleDeleteUser = (user: any) => {
    setConfirmAlert({
      show: true, title: '사용자 삭제', isDanger: true,
      message: <><span className="text-amber-400 font-bold">{user.name}({user.student_id})</span> 사용자를 데이터베이스에서 완전히 삭제하시겠습니까?<br/>이 작업은 되돌릴 수 없습니다.</>,
      onConfirm: async () => {
        await supabase.from('users').delete().eq('student_id', user.student_id);
        setConfirmAlert(prev => ({ ...prev, show: false }));
        fetchUsers();
      }
    });
  };

  const handleModalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const { type, user } = actionModal;

    if (type === 'add') {
      setConfirmAlert({
        show: true, title: '사용자 등록',
        message: <><span className="text-amber-400 font-bold">{addUserForm.name}</span> 사용자를 시스템에 등록하시겠습니까?</>,
        onConfirm: async () => {
          await supabase.from('users').insert([{ ...addUserForm }]);
          closeModals(); fetchUsers();
        }
      });
    } 
    else if (type === 'role') {
      setConfirmAlert({
        show: true, title: '권한 변경',
        message: <><span className="text-amber-400 font-bold">{user.name}</span>님의 권한을 <span className="text-blue-400 font-bold">[{roleForm}]</span>(으)로 변경하시겠습니까?</>,
        onConfirm: async () => {
          await supabase.from('users').update({ role: roleForm }).eq('student_id', user.student_id);
          closeModals(); fetchUsers();
        }
      });
    }
    else if (type === 'penalty') {
      const isAdd = penaltyForm.action === 'add';
      const currentPts = user.penalty_points || 0;
      const targetPts = isAdd ? currentPts + penaltyForm.points : Math.max(0, currentPts - penaltyForm.points);
      
      setConfirmAlert({
        show: true, title: '패널티 점수 조정', isDanger: !isAdd,
        message: <><span className="text-amber-400 font-bold">{user.name}</span>님의 패널티 점수를 <br/>기존 {currentPts}점에서 <span className="font-bold text-white">{targetPts}점</span>으로 변경하시겠습니까?</>,
        onConfirm: async () => {
          await supabase.from('users').update({ penalty_points: targetPts }).eq('student_id', user.student_id);
          closeModals(); fetchUsers();
        }
      });
    }
    else if (type === 'suspend') {
      const isClearing = !suspendForm;
      setConfirmAlert({
        show: true, title: isClearing ? '정지 해제' : '대여/예약 정지',
        message: isClearing 
          ? <><span className="text-amber-400 font-bold">{user.name}</span>님의 정지 상태를 해제하시겠습니까?</>
          : <><span className="text-amber-400 font-bold">{user.name}</span>님을 <span className="text-red-400 font-bold">{suspendForm}</span>일까지 대여 및 예약 정지 처리하시겠습니까?</>,
        onConfirm: async () => {
          const targetDate = isClearing ? null : new Date(suspendForm + 'T23:59:59').toISOString();
          await supabase.from('users').update({ penalty_end_date: targetDate }).eq('student_id', user.student_id);
          closeModals(); fetchUsers();
        }
      });
    }
  };

  const closeModals = () => {
    setActionModal({ show: false, type: 'add' });
    setConfirmAlert(prev => ({ ...prev, show: false }));
  };

  if (isAuthLoading) return null;

  return (
    <div className="p-4 md:p-8 bg-neutral-950 min-h-screen text-white font-sans selection:bg-amber-500/30 flex flex-col">
      
      <style dangerouslySetInnerHTML={{__html: `
        .custom-scrollbar::-webkit-scrollbar { width: 8px; height: 8px; } 
        .custom-scrollbar::-webkit-scrollbar-track { background: #171717; border-radius: 9999px; } 
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #404040; border-radius: 9999px; } 
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #52525B; }
      `}}/>

      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-neutral-800 gap-4 shrink-0">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-neutral-100 flex items-center gap-2">
            <Users className="w-6 h-6 text-amber-500" /> 사용자 및 패널티 관리
          </h2>
          <p className="text-xs md:text-sm text-neutral-400 mt-1">학생, 근로학생, 조교의 권한을 관리하고 패널티 및 대여 정지 상태를 제어합니다.</p>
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
        
      {/* 🔥 필터 및 검색 툴바 */}
      <div className="flex flex-wrap lg:flex-nowrap w-full mb-6 gap-3 shrink-0">
        <div className="relative flex items-center w-full sm:w-[calc(50%-6px)] lg:w-32 shrink-0">
          <Filter className="absolute left-3 w-4 h-4 text-neutral-400" />
          <select value={selectedGrade} onChange={(e) => setSelectedGrade(e.target.value)} className="w-full bg-neutral-900 border border-neutral-700 rounded-lg pl-9 pr-4 py-2.5 text-sm text-white focus:outline-none focus:border-amber-500 appearance-none cursor-pointer">
            <option value="전체">학년 전체</option>
            {['1', '2', '3', '4'].map(g => <option key={g} value={g}>{g}학년</option>)}
          </select>
        </div>
        <div className="relative flex items-center w-full sm:w-[calc(50%-6px)] lg:w-32 shrink-0">
          <Filter className="absolute left-3 w-4 h-4 text-neutral-400" />
          <select value={selectedClass} onChange={(e) => setSelectedClass(e.target.value)} className="w-full bg-neutral-900 border border-neutral-700 rounded-lg pl-9 pr-4 py-2.5 text-sm text-white focus:outline-none focus:border-amber-500 appearance-none cursor-pointer">
            <option value="전체">반 전체</option>
            {['A', 'B', 'Y'].map(c => <option key={c} value={c}>{c}반</option>)}
          </select>
        </div>
        <div className="relative flex items-center w-full sm:w-[calc(50%-6px)] lg:w-36 shrink-0">
          <Shield className="absolute left-3 w-4 h-4 text-neutral-400" />
          <select value={selectedRole} onChange={(e) => setSelectedRole(e.target.value)} className="w-full bg-neutral-900 border border-neutral-700 rounded-lg pl-9 pr-4 py-2.5 text-sm text-white focus:outline-none focus:border-amber-500 appearance-none cursor-pointer">
            <option value="전체">역할 전체</option>
            {['학생', '근로학생', '조교'].map(r => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
        <div className="relative flex items-center w-full sm:w-[calc(50%-6px)] lg:w-auto flex-1">
          <Search className="absolute left-3 w-4 h-4 text-neutral-400" />
          <input type="text" placeholder="이름, 학번, 이메일 검색..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="w-full bg-neutral-900 border border-neutral-700 rounded-lg pl-9 pr-4 py-2.5 text-sm text-white focus:outline-none focus:border-amber-500 transition" />
        </div>
        <button onClick={() => openModal('add')} className="w-full lg:w-auto flex items-center justify-center gap-2 px-5 py-2.5 bg-amber-500 text-neutral-950 font-bold rounded-lg hover:bg-amber-400 transition shrink-0 shadow-lg shadow-amber-500/10">
          <UserPlus size={18} /> 사용자 등록
        </button>
      </div>

      {/* 사용자 목록 테이블 (재물조사 디자인 통일 적용) */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden shadow-xl flex flex-col flex-1">
        <div className="overflow-x-auto custom-scrollbar flex-1">
          <table className="w-full text-xs md:text-sm text-left whitespace-nowrap table-fixed min-w-[900px]">
            <thead className="bg-neutral-800 text-neutral-300 border-b border-neutral-700">
              <tr>
                <th className="p-3 pl-4 w-[12%] font-semibold">이름</th>
                <th className="p-3 w-[15%] font-semibold">학번</th>
                <th className="p-3 w-[12%] font-semibold">소속</th>
                <th className="p-3 text-center w-[12%] font-semibold">권한</th>
                <th className="p-3 text-center w-[14%] font-semibold">패널티 점수</th>
                <th className="p-3 text-center w-[20%] font-semibold">대여/예약 정지</th>
                <th className="p-3 text-center w-[15%] font-semibold">관리</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800">
              {loading ? (
                <tr><td colSpan={7} className="p-8 text-center text-neutral-500">데이터를 불러오는 중입니다...</td></tr>
              ) : paginatedUsers.length === 0 ? (
                <tr><td colSpan={7} className="p-8 text-center text-neutral-500">검색된 사용자가 없습니다.</td></tr>
              ) : (
                paginatedUsers.map(user => {
                  const isSuspended = user.penalty_end_date && new Date(user.penalty_end_date).getTime() > Date.now();
                  const pPoints = user.penalty_points || 0;

                  return (
                    <tr key={user.student_id} className="hover:bg-neutral-800/50 transition">
                      <td className="p-3 pl-4">
                        <div className="font-bold text-neutral-100">{user.name}</div>
                        <div className="text-[10px] text-neutral-500 truncate mt-0.5">{user.email || '-'}</div>
                      </td>
                      <td className="p-3">
                        <span className="text-sm font-mono text-neutral-300 tracking-tight">{user.student_id || '학번없음'}</span>
                      </td>
                      <td className="p-3 text-neutral-300">
                        {user.grade ? `${user.grade}학년` : ''} {user.class_name ? `${user.class_name}반` : ''}
                      </td>
                      <td className="p-3 text-center">
                        <button onClick={() => openModal('role', user)} className={`px-2.5 py-1 rounded text-xs font-bold border transition hover:opacity-80 ${getRoleBadge(user.role || '학생')}`}>
                          {user.role || '학생'}
                        </button>
                      </td>
                      <td className="p-3 text-center">
                        <button onClick={() => openModal('penalty', user)} className={`flex items-center justify-center gap-1.5 mx-auto px-3 py-1.5 rounded-lg border transition ${pPoints > 0 ? 'bg-red-500/10 text-red-400 border-red-500/30 hover:bg-red-500/20' : 'bg-neutral-950 text-neutral-400 border-neutral-700 hover:bg-neutral-800'}`}>
                          <AlertTriangle size={14} className={pPoints > 0 ? 'text-red-500' : 'text-neutral-500'} />
                          <span className="font-bold">{pPoints}점</span>
                        </button>
                      </td>
                      <td className="p-3 text-center">
                        <button onClick={() => openModal('suspend', user)} className={`flex flex-col items-center justify-center mx-auto px-3 py-1.5 rounded-lg border transition w-[110px] ${isSuspended ? 'bg-rose-500/10 border-rose-500/30 hover:bg-rose-500/20' : 'bg-neutral-950 border-neutral-700 hover:bg-neutral-800 text-neutral-400'}`}>
                          {isSuspended ? (
                            <>
                              <span className="text-[10px] font-bold text-rose-500 flex items-center gap-1"><CalendarX size={12}/> 정지 중</span>
                              <span className="text-xs text-rose-400 font-medium mt-0.5">~ {user.penalty_end_date.split('T')[0]}</span>
                            </>
                          ) : (
                            <span className="text-xs font-bold flex items-center gap-1"><CheckCircle size={14}/> 정상</span>
                          )}
                        </button>
                      </td>
                      <td className="p-3 text-center">
                        <button onClick={() => handleDeleteUser(user)} className="p-2 bg-neutral-950 text-neutral-400 hover:text-red-400 hover:bg-red-500/10 border border-neutral-700 hover:border-red-500/30 rounded-lg transition" title="사용자 삭제">
                          <Trash2 size={16} />
                        </button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* 하단 페이징 컨트롤 (조건 없이 항상 표시) */}
        <div className="flex justify-between items-center p-4 bg-neutral-800/50 border-t border-neutral-700 shrink-0">
          <span className="text-xs text-neutral-400 font-medium">총 {filteredUsers.length}명</span>
          <div className="flex items-center gap-4">
            <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} className="p-1.5 rounded-md bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 disabled:cursor-not-allowed transition">
              <ChevronLeft size={16} />
            </button>
            <span className="text-sm font-bold text-neutral-200">{currentPage} <span className="text-neutral-500 font-normal">/ {totalPages}</span></span>
            <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} className="p-1.5 rounded-md bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 disabled:cursor-not-allowed transition">
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* ---------------------------------------------------------------------- */}
      {/* 🔥 작업 모달 팝업들 */}
      {/* ---------------------------------------------------------------------- */}
      {actionModal.show && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={closeModals}>
          <form onSubmit={handleModalSubmit} className="bg-neutral-900 border border-neutral-700 rounded-2xl w-full max-w-md shadow-2xl flex flex-col" onClick={e => e.stopPropagation()}>
            
            <div className="bg-neutral-800 p-5 flex justify-between items-center border-b border-neutral-700 rounded-t-2xl">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                {actionModal.type === 'add' && <><UserPlus className="text-amber-500 w-5 h-5"/> 사용자 등록</>}
                {actionModal.type === 'role' && <><Shield className="text-blue-500 w-5 h-5"/> 권한 변경</>}
                {actionModal.type === 'penalty' && <><AlertTriangle className="text-red-500 w-5 h-5"/> 패널티 점수 관리</>}
                {actionModal.type === 'suspend' && <><CalendarX className="text-rose-500 w-5 h-5"/> 정지 기간 설정</>}
              </h3>
              <button type="button" onClick={closeModals} className="text-neutral-400 hover:text-white transition bg-neutral-950 p-1.5 rounded-full"><X size={16} /></button>
            </div>

            <div className="p-6 space-y-5">
              {actionModal.user && (
                <div className="flex items-center justify-center gap-2 p-3 bg-neutral-950 border border-neutral-800 rounded-xl mb-2">
                  <span className="text-sm font-bold text-amber-500">{actionModal.user.name}</span>
                  <span className="text-xs text-neutral-400 font-mono">({actionModal.user.student_id})</span>
                </div>
              )}

              {actionModal.type === 'add' && (
                <>
                  <div><label className="block text-xs font-bold text-neutral-400 mb-1.5">이름 *</label><input required type="text" value={addUserForm.name} onChange={e=>setAddUserForm({...addUserForm, name: e.target.value})} className="w-full bg-neutral-950 border border-neutral-700 rounded-lg p-3 text-sm text-white focus:outline-none focus:border-amber-500" placeholder="홍길동" /></div>
                  <div><label className="block text-xs font-bold text-neutral-400 mb-1.5">학번 *</label><input required type="text" value={addUserForm.student_id} onChange={e=>setAddUserForm({...addUserForm, student_id: e.target.value})} className="w-full bg-neutral-950 border border-neutral-700 rounded-lg p-3 text-sm text-white focus:outline-none focus:border-amber-500 font-mono" placeholder="2024108000" /></div>
                  <div><label className="block text-xs font-bold text-neutral-400 mb-1.5">이메일 (선택)</label><input type="email" value={addUserForm.email} onChange={e=>setAddUserForm({...addUserForm, email: e.target.value})} className="w-full bg-neutral-950 border border-neutral-700 rounded-lg p-3 text-sm text-white focus:outline-none focus:border-amber-500" placeholder="example@gmail.com" /></div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-neutral-400 mb-1.5">학년</label>
                      <select value={addUserForm.grade} onChange={e=>setAddUserForm({...addUserForm, grade: e.target.value})} className="w-full bg-neutral-950 border border-neutral-700 rounded-lg p-3 text-sm text-white focus:outline-none focus:border-amber-500">
                        {['1','2','3','4'].map(g => <option key={g} value={g}>{g}학년</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-neutral-400 mb-1.5">반</label>
                      <select value={addUserForm.class_name} onChange={e=>setAddUserForm({...addUserForm, class_name: e.target.value})} className="w-full bg-neutral-950 border border-neutral-700 rounded-lg p-3 text-sm text-white focus:outline-none focus:border-amber-500">
                        {['A','B','Y'].map(c => <option key={c} value={c}>{c}반</option>)}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-neutral-400 mb-1.5">권한</label>
                    <select value={addUserForm.role} onChange={e=>setAddUserForm({...addUserForm, role: e.target.value})} className="w-full bg-neutral-950 border border-neutral-700 rounded-lg p-3 text-sm text-white focus:outline-none focus:border-amber-500">
                      {['학생', '근로학생', '조교'].map(r => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </div>
                </>
              )}

              {actionModal.type === 'role' && (
                <div>
                  <label className="block text-xs font-bold text-neutral-400 mb-2">새로운 권한 선택</label>
                  <div className="grid grid-cols-3 gap-2">
                    {['학생', '근로학생', '조교'].map(r => (
                      <button key={r} type="button" onClick={() => setRoleForm(r)} className={`p-3 rounded-xl border text-sm font-bold transition ${roleForm === r ? 'bg-blue-500/20 border-blue-500 text-blue-400' : 'bg-neutral-950 border-neutral-800 text-neutral-500 hover:border-neutral-600'}`}>
                        {r}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-neutral-500 mt-3 flex items-start gap-1"><ShieldAlert size={14} className="text-amber-500 shrink-0"/> '조교' 권한 부여 시 관리자 대시보드의 모든 기능에 접근할 수 있게 됩니다.</p>
                </div>
              )}

              {actionModal.type === 'penalty' && (
                <div>
                  <label className="block text-xs font-bold text-neutral-400 mb-2">점수 조정 방식</label>
                  <div className="flex gap-2 mb-5">
                    <button type="button" onClick={() => setPenaltyForm(p => ({...p, action: 'add'}))} className={`flex-1 p-2.5 rounded-lg border text-sm font-bold transition ${penaltyForm.action === 'add' ? 'bg-red-500/20 border-red-500 text-red-400' : 'bg-neutral-950 border-neutral-800 text-neutral-500 hover:border-neutral-600'}`}>+ 점수 부여</button>
                    <button type="button" onClick={() => setPenaltyForm(p => ({...p, action: 'sub'}))} className={`flex-1 p-2.5 rounded-lg border text-sm font-bold transition ${penaltyForm.action === 'sub' ? 'bg-green-500/20 border-green-500 text-green-400' : 'bg-neutral-950 border-neutral-800 text-neutral-500 hover:border-neutral-600'}`}>- 점수 차감</button>
                  </div>
                  <label className="block text-xs font-bold text-neutral-400 mb-2">적용할 점수 (현재: {actionModal.user?.penalty_points || 0}점)</label>
                  <input type="number" min="1" max="100" required value={penaltyForm.points} onChange={e=>setPenaltyForm(p => ({...p, points: parseInt(e.target.value) || 0}))} className="w-full bg-neutral-950 border border-neutral-700 rounded-lg p-3 text-center text-xl font-bold text-white focus:outline-none focus:border-red-500 transition" />
                </div>
              )}

              {actionModal.type === 'suspend' && (
                <div>
                  <label className="block text-xs font-bold text-neutral-400 mb-2">예약/대여 정지 종료일 설정</label>
                  <input type="date" value={suspendForm} onChange={e=>setSuspendForm(e.target.value)} min={new Date().toISOString().split('T')[0]} className="w-full bg-neutral-950 border border-neutral-700 rounded-lg p-3 text-sm text-white focus:outline-none focus:border-rose-500 transition mb-3" />
                  <button type="button" onClick={() => setSuspendForm('')} className="w-full p-2.5 rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-400 hover:bg-neutral-800 hover:text-white transition text-xs font-bold flex items-center justify-center gap-1.5">
                    <CheckCircle size={14}/> 정지 상태 초기화 (즉시 해제)
                  </button>
                  <p className="text-[11px] text-neutral-500 mt-4 leading-relaxed">설정된 날짜의 자정(23:59)까지 학생의 모든 스튜디오/기자재 예약 권한이 차단됩니다.</p>
                </div>
              )}

            </div>

            <div className="p-4 bg-neutral-950 border-t border-neutral-800 flex justify-end gap-3 rounded-b-2xl">
              <button type="button" onClick={closeModals} className="px-5 py-2.5 text-sm font-bold text-neutral-400 hover:text-white transition">취소</button>
              <button type="submit" className="px-6 py-2.5 bg-amber-500 text-neutral-950 text-sm font-bold rounded-lg hover:bg-amber-400 transition shadow-lg shadow-amber-500/20">저장하기</button>
            </div>
          </form>
        </div>
      )}

      {/* ---------------------------------------------------------------------- */}
      {/* 🔥 커스텀 컨펌 경고창 (z-[100] 가장 위) */}
      {/* ---------------------------------------------------------------------- */}
      {confirmAlert.show && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-neutral-900 border border-neutral-700 rounded-2xl p-6 md:p-8 w-full max-w-sm shadow-2xl relative flex flex-col items-center text-center">
            <div className={`w-14 h-14 rounded-full flex items-center justify-center mb-5 ${confirmAlert.isDanger ? 'bg-red-500/20 border-red-500/50 text-red-500' : 'bg-amber-500/20 border-amber-500/50 text-amber-500'} border shadow-inner`}>
              <HelpCircle className="w-7 h-7" />
            </div>
            <h3 className="text-xl font-bold text-white mb-3">{confirmAlert.title}</h3>
            <div className="text-sm text-neutral-400 mb-8 leading-relaxed break-keep">{confirmAlert.message}</div>
            <div className="flex gap-3 w-full">
              <button onClick={() => setConfirmAlert(prev => ({ ...prev, show: false }))} className="flex-1 py-3 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-neutral-400 font-bold transition">취소</button>
              <button onClick={confirmAlert.onConfirm} className={`flex-1 py-3 rounded-xl font-bold transition shadow-lg text-white ${confirmAlert.isDanger ? 'bg-red-600 hover:bg-red-500 shadow-red-900/20' : 'bg-amber-600 hover:bg-amber-500 shadow-amber-900/20'}`}>실행</button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}