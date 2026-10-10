"use client";
import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import ResetPushNotificationButton from '@/components/ResetPushNotificationButton';
import { supabase } from '@/lib/supabase';
import { useAdminAuth, useLogout } from '@/lib/hooks';
import { formatDateTimeClean, getRoleBadge } from '@/lib/utils';
import { 
  Users, Search, ChevronLeft, ChevronRight, UserPlus, RotateCcw,
  ShieldAlert, Shield, ShieldCheck, Trash2, Edit, X,
  GraduationCap, AlertTriangle, CalendarX, CheckCircle, HelpCircle,
  Filter, FileText, Lightbulb
} from 'lucide-react';

export default function UsersManager() {
  const { userInfo, isAuthLoading } = useAdminAuth();
  const handleLogout = useLogout();

  const [usersList, setUsersList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGrade, setSelectedGrade] = useState('전체');
  const [selectedClass, setSelectedClass] = useState('전체');
  const [selectedRole, setSelectedRole] = useState('전체');
  
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10); 

  const [confirmAlert, setConfirmAlert] = useState<{ show: boolean, title: string, message: React.ReactNode | string, onConfirm: () => void, isDanger?: boolean }>({ show: false, title: '', message: '', onConfirm: () => {} });
  const [infoAlert, setInfoAlert] = useState<{ show: boolean, message: string }>({ show: false, message: '' });
  const [actionModal, setActionModal] = useState<{ show: boolean, type: 'add' | 'edit' | 'role' | 'penalty' | 'suspend', user?: any }>({ show: false, type: 'add' });

  const [historyModal, setHistoryModal] = useState<{ show: boolean, user: any, penalties: any[], isLoading: boolean }>({ show: false, user: null, penalties: [], isLoading: false });

  const [resetModal, setResetModal] = useState({
    show: false, step: 1 as 1 | 2,
    items: { studioRes: false, equipRentals: false, users: false, penalties: false, absenceRecords: false },
    gradeFilter: '전체', classFilter: '전체', isLoading: false
  });

  const [userForm, setUserForm] = useState({ name: '', student_id: '', email: '', grade: '1', class_name: 'A', role: '학생' });
  const [roleForm, setRoleForm] = useState('학생');
  const [penaltyForm, setPenaltyForm] = useState({ points: 0, action: 'add', reason: '' }); 
  const [suspendForm, setSuspendForm] = useState(''); 

  useEffect(() => {
    fetchUsers();
    const uChannel = supabase.channel('rt_users').on('postgres_changes', { event: '*', schema: 'public', table: 'users' }, fetchUsers).subscribe();
    const pChannel = supabase.channel('rt_penalties').on('postgres_changes', { event: '*', schema: 'public', table: 'penalties' }, fetchUsers).subscribe();
    return () => { supabase.removeChannel(uChannel); supabase.removeChannel(pChannel); };
  }, []);

  const fetchUsers = async () => {
    setLoading(true);
    const [usersRes, penaltiesRes] = await Promise.all([
      supabase.from('users').select('*'),
      supabase.from('penalties').select('*')
    ]);

    const uData = usersRes.data || [];
    const pData = penaltiesRes.data || [];

    const penaltyMap = new Map<string, number>();
    for (const p of pData) penaltyMap.set(p.student_id, (penaltyMap.get(p.student_id) || 0) + (Number(p.points) || 0));
    const usersWithScore = uData.map(u => ({ ...u, calculated_penalty: Math.max(0, penaltyMap.get(u.student_id) || 0) }));

    setUsersList(usersWithScore);
    setLoading(false);
  };

  useEffect(() => {
    const calculateItemsPerPage = () => {
      const availableHeight = window.innerHeight - 360; 
      const rowHeight = 70; 
      const calculatedItems = Math.floor(availableHeight / rowHeight);
      setItemsPerPage(Math.max(5, Math.min(calculatedItems, 30)));
    };

    calculateItemsPerPage();
    window.addEventListener('resize', calculateItemsPerPage);
    return () => window.removeEventListener('resize', calculateItemsPerPage);
  }, []);

  const filteredUsers = useMemo(() => {
    let filtered = usersList.filter(u => {
      const matchGrade = selectedGrade === '전체' || String(u.grade) === selectedGrade;
      const matchClass = selectedClass === '전체' || u.class_name === selectedClass;
      const matchRole = selectedRole === '전체' || (u.role || '학생') === selectedRole;
      const q = searchQuery.toLowerCase();
      const matchSearch = q === '' || (u.name?.toLowerCase().includes(q) || u.student_id?.includes(q) || u.email?.toLowerCase().includes(q));

      return matchGrade && matchClass && matchRole && matchSearch;
    });

    const roleOrder: Record<string, number> = { '조교': 0, '근로학생': 1, '학생': 2 };
    const classOrder: Record<string, number> = { 'Y': 0, 'A': 1, 'B': 2 };

    filtered.sort((a, b) => {
      const aRole = roleOrder[a.role] ?? 3;
      const bRole = roleOrder[b.role] ?? 3;
      if (aRole !== bRole) return aRole - bRole;

      const aGradeNum = parseInt(a.grade);
      const bGradeNum = parseInt(b.grade);
      const aIsNum = !isNaN(aGradeNum);
      const bIsNum = !isNaN(bGradeNum);
      if (aIsNum && bIsNum && aGradeNum !== bGradeNum) return bGradeNum - aGradeNum;
      if (aIsNum && !bIsNum) return 1;
      if (!aIsNum && bIsNum) return -1;

      const aC = classOrder[a.class_name] ?? 3;
      const bC = classOrder[b.class_name] ?? 3;
      if (aC !== bC) return aC - bC;

      return (a.student_id || '').localeCompare(b.student_id || '');
    });

    return filtered;
  }, [usersList, searchQuery, selectedGrade, selectedClass, selectedRole]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / itemsPerPage));
  const paginatedUsers = useMemo(() => filteredUsers.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage), [filteredUsers, currentPage, itemsPerPage]);

  useEffect(() => { setCurrentPage(1); }, [searchQuery, selectedGrade, selectedClass, selectedRole]);

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [totalPages, currentPage]);

  const openModal = (type: 'add' | 'edit' | 'role' | 'penalty' | 'suspend', user: any = null) => {
    if (type === 'role' && userInfo?.role !== '조교') {
      setInfoAlert({ show: true, message: '권한 변경은 조교만 가능합니다.' });
      return;
    }

    if (type === 'edit' && user) {
      setUserForm({ 
        name: user.name || '', 
        student_id: user.student_id || '', 
        email: user.email || '', 
        grade: String(user.grade || '1'), 
        class_name: user.class_name || 'A', 
        role: user.role || '학생' 
      });
    } else if (type === 'add') {
      setUserForm({ name: '', student_id: '', email: '', grade: '1', class_name: 'A', role: '학생' });
    }

    if (user) {
      if (type === 'role') setRoleForm(user.role || '학생');
      if (type === 'penalty') setPenaltyForm({ points: 1, action: 'add', reason: '' }); 
      if (type === 'suspend') setSuspendForm(user.penalty_end_date ? new Date(user.penalty_end_date).toISOString().split('T')[0] : '');
    }
    
    setActionModal({ show: true, type, user });
  };

  const openHistoryModal = async (user: any) => {
    setHistoryModal({ show: true, user, penalties: [], isLoading: true });
    const { data, error } = await supabase
      .from('penalties')
      .select('*')
      .eq('student_id', user.student_id)
      .order('created_at', { ascending: false });
      
    if (error) console.error(error);
    setHistoryModal({ show: true, user, penalties: data || [], isLoading: false });
  };

  const handleDeletePenaltyEntry = (penalty: any) => {
    const pts = Number(penalty.points) || 0;
    setConfirmAlert({
      show: true, title: '패널티 삭제', isDanger: true,
      message: <>이 패널티 기록(<span className="text-red-400 font-bold">{pts > 0 ? `+${pts}` : pts}점</span>)을 삭제하시겠습니까?<br />기록이 완전히 삭제되며 점수에서도 차감됩니다.</>,
      onConfirm: async () => {
        await supabase.from('penalties').delete().eq('id', penalty.id);
        setHistoryModal(prev => ({ ...prev, penalties: prev.penalties.filter(p => p.id !== penalty.id) }));
        setConfirmAlert(prev => ({ ...prev, show: false }));
      }
    });
  };

  const handleDeleteUser = (user: any) => {
    setConfirmAlert({
      show: true, title: '사용자 삭제', isDanger: true,
      message: <><span className="text-indigo-300 font-bold">{user.name}({user.student_id})</span> 사용자를 데이터베이스에서 완전히 삭제하시겠습니까?<br/>이 작업은 되돌릴 수 없습니다.</>,
      onConfirm: async () => {
        await supabase.from('users').delete().eq('student_id', user.student_id);
        setConfirmAlert(prev => ({ ...prev, show: false }));
        fetchUsers();
      }
    });
  };

  const handleModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const { type, user } = actionModal;

    if (type === 'add') {
      setConfirmAlert({
        show: true, title: '사용자 등록',
        message: <><span className="text-indigo-300 font-bold">{userForm.name}</span> 사용자를 시스템에 등록하시겠습니까?</>,
        onConfirm: async () => {
          await supabase.from('users').insert([{ ...userForm }]);
          closeModals(); fetchUsers();
        }
      });
    } 
    else if (type === 'edit') {
      setConfirmAlert({
        show: true, title: '사용자 수정',
        message: <><span className="text-indigo-300 font-bold">{userForm.name}</span> 사용자의 정보를 수정하시겠습니까?</>,
        onConfirm: async () => {
          await supabase.from('users').update({ 
            name: userForm.name,
            email: userForm.email,
            grade: userForm.grade,
            class_name: userForm.class_name,
            role: userForm.role
          }).eq('student_id', user.student_id);
          closeModals(); fetchUsers();
        }
      });
    }
    else if (type === 'role') {
      setConfirmAlert({
        show: true, title: '권한 변경',
        message: <><span className="text-indigo-300 font-bold">{user.name}</span>님의 권한을 <span className="text-blue-400 font-bold">[{roleForm}]</span>(으)로 변경하시겠습니까?</>,
        onConfirm: async () => {
          await supabase.from('users').update({ role: roleForm }).eq('student_id', user.student_id);
          closeModals(); fetchUsers();
        }
      });
    }
    else if (type === 'penalty') {
      const isAdd = penaltyForm.action === 'add';
      const pointsToApply = isAdd ? penaltyForm.points : -penaltyForm.points;
      const currentPts = user.calculated_penalty || 0;
      const targetPts = Math.max(0, currentPts + pointsToApply);
      
      setConfirmAlert({
        show: true, title: '패널티 점수 조정', isDanger: !isAdd,
        message: <><span className="text-indigo-300 font-bold">{user.name}</span>님의 패널티 점수를 <br/>기존 {currentPts}점에서 <span className="font-bold text-white">{targetPts}점</span>으로 변경하시겠습니까?</>,
        onConfirm: async () => {
          const reasonText = penaltyForm.reason.trim() 
            ? penaltyForm.reason.trim() 
            : (isAdd ? `패널티 부여` : `패널티 차감 (관리자 직권)`);

          try {
            // 🔥 프론트엔드는 이제 API에 넘겨주기만 하면 끝입니다!
            const response = await fetch('/api/penalties', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                student_id: user.student_id,
                points: pointsToApply, 
                reason: reasonText
              })
            });

            if (!response.ok) {
              const errorData = await response.json();
              throw new Error(errorData.error || 'API 요청 실패');
            }
          } catch (error) {
            console.error(error);
            setInfoAlert({ show: true, message: "패널티 처리에 실패했습니다." });
          }

          closeModals(); fetchUsers();
        }
      });
    }
    else if (type === 'suspend') {
      const isClearing = !suspendForm;
      setConfirmAlert({
        show: true, title: isClearing ? '정지 해제' : '대여/예약 정지',
        message: isClearing 
          ? <><span className="text-indigo-300 font-bold">{user.name}</span>님의 정지 상태를 해제하시겠습니까?</>
          : <><span className="text-indigo-300 font-bold">{user.name}</span>님을 <span className="text-red-400 font-bold">{suspendForm}</span>일까지 대여 및 예약 정지 처리하시겠습니까?</>,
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

  const closeResetModal = () => setResetModal({ show: false, step: 1, items: { studioRes: false, equipRentals: false, users: false, penalties: false, absenceRecords: false }, gradeFilter: '전체', classFilter: '전체', isLoading: false });

  const handleResetSemester = async () => {
    setResetModal(prev => ({ ...prev, isLoading: true }));
    const ops: any[] = [];

    if (resetModal.items.studioRes) {
      ops.push(supabase.from('studio_reservations').delete().gte('id', 0));
      ops.push(supabase.from('studio_schedules').delete().gte('id', 0));
    }
    if (resetModal.items.equipRentals) ops.push(supabase.from('equipment_rentals').delete().gte('id', 0));
    if (resetModal.items.users) {
      let q: any = supabase.from('users').delete().neq('role', '조교');
      if (resetModal.gradeFilter !== '전체') q = q.eq('grade', resetModal.gradeFilter);
      if (resetModal.classFilter !== '전체') q = q.eq('class_name', resetModal.classFilter);
      ops.push(q);
    }
    if (resetModal.items.penalties) {
      ops.push(supabase.from('penalties').delete().gte('id', 0));
      ops.push(supabase.from('users').update({ penalty_end_date: null }).not('penalty_end_date', 'is', null));
    }
    if (resetModal.items.absenceRecords) ops.push(supabase.from('absence_records').delete().gte('id', 0));

    await Promise.all(ops);
    closeResetModal();
    fetchUsers();
  };

  if (isAuthLoading) return null;

  return (
    <div className="p-4 md:p-8 bg-neutral-950 min-h-dvh text-white font-sans selection:bg-indigo-400/30 flex flex-col">

      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-neutral-800 gap-4 shrink-0">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-neutral-100 flex items-center gap-2">
            <Users className="w-6 h-6 text-indigo-400" /> 사용자 및 패널티 관리
          </h2>
          <p className="text-xs md:text-sm text-neutral-400 mt-1">학생, 근로학생, 조교의 권한을 관리하고 패널티 및 대여 정지 상태를 제어합니다.</p>
        </div>
        <div className="flex items-center space-x-3 w-full lg:w-auto justify-between lg:justify-end">
          <ResetPushNotificationButton />
          <Link href="/" onClick={() => sessionStorage.setItem("viewAsStudent", "true")} className="px-3 md:px-4 py-2 text-xs md:text-sm font-bold text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 rounded-lg transition shrink-0 flex items-center gap-1.5 shadow-sm">
            <GraduationCap className="w-4 h-4" /><span>학생</span>
          </Link>
          <div className="bg-neutral-900 border border-neutral-800 px-3 md:px-4 py-2 rounded-lg flex items-center space-x-3 truncate shadow-sm">
            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getRoleBadge(userInfo?.role || '조교')}`}>{userInfo?.role || '조교'}</span>
            <span className="text-xs md:text-sm font-medium text-neutral-300 truncate">{userInfo ? <>{userInfo.prefix}<span className="font-bold text-neutral-100">{userInfo.name}</span>{userInfo.studentId}</> : '사용자'}</span>
          </div>
          <button onClick={handleLogout} className="px-3 md:px-4 py-2 text-xs md:text-sm font-medium text-neutral-400 hover:text-red-400 rounded-lg hover:bg-neutral-800 transition shrink-0 active:scale-[0.97]">로그아웃</button>
        </div>
      </header>
        
      <div className="flex flex-wrap lg:flex-nowrap w-full mb-6 gap-3 shrink-0">
        <div className="relative flex items-center w-full sm:w-[calc(50%-6px)] lg:w-32 shrink-0">
          <Filter className="absolute left-3 w-4 h-4 text-neutral-400" />
          <select value={selectedGrade} onChange={(e) => setSelectedGrade(e.target.value)} className="w-full bg-neutral-900 border border-neutral-700 rounded-md pl-9 pr-4 py-2 text-sm text-white focus:outline-none focus:border-indigo-400 appearance-none cursor-pointer">
            <option value="전체">학년 전체</option>
            {['1', '2', '3', '4'].map(g => <option key={g} value={g}>{g}학년</option>)}
          </select>
        </div>
        <div className="relative flex items-center w-full sm:w-[calc(50%-6px)] lg:w-32 shrink-0">
          <Filter className="absolute left-3 w-4 h-4 text-neutral-400" />
          <select value={selectedClass} onChange={(e) => setSelectedClass(e.target.value)} className="w-full bg-neutral-900 border border-neutral-700 rounded-md pl-9 pr-4 py-2 text-sm text-white focus:outline-none focus:border-indigo-400 appearance-none cursor-pointer">
            <option value="전체">반 전체</option>
            {['A', 'B', 'Y'].map(c => <option key={c} value={c}>{c}반</option>)}
          </select>
        </div>
        <div className="relative flex items-center w-full sm:w-[calc(50%-6px)] lg:w-36 shrink-0">
          <Shield className="absolute left-3 w-4 h-4 text-neutral-400" />
          <select value={selectedRole} onChange={(e) => setSelectedRole(e.target.value)} className="w-full bg-neutral-900 border border-neutral-700 rounded-md pl-9 pr-4 py-2 text-sm text-white focus:outline-none focus:border-indigo-400 appearance-none cursor-pointer">
            <option value="전체">역할 전체</option>
            {['학생', '근로학생', '조교'].map(r => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
        <div className="relative flex items-center w-full sm:w-[calc(50%-6px)] lg:w-auto flex-1">
          <Search className="absolute left-3 w-4 h-4 text-neutral-400" />
          <input type="text" placeholder="이름, 학번, 이메일 검색..." aria-label="이름, 학번, 이메일 검색" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="w-full bg-neutral-900 border border-neutral-700 rounded-md pl-9 pr-4 py-2 text-sm text-white focus:outline-none focus:border-indigo-400 transition" />
        </div>
        <button onClick={() => setResetModal(prev => ({ ...prev, show: true }))} className="w-full lg:w-auto flex items-center justify-center gap-2 px-4 py-2 bg-red-500/10 text-red-400 font-bold rounded-md hover:bg-red-500/20 border border-red-500/20 transition shrink-0">
          <RotateCcw size={16} /> 학기 초기화
        </button>
        <button onClick={() => openModal('add')} className="w-full lg:w-auto flex items-center justify-center gap-2 px-4 py-2 bg-emerald-600 text-white font-bold rounded-md hover:bg-emerald-500 transition shrink-0 shadow-lg shadow-emerald-600/10">
          <UserPlus size={16} /> 사용자 등록
        </button>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-lg overflow-hidden shadow-xl flex flex-col flex-1 min-h-0">
        <div className="overflow-x-auto custom-scrollbar flex-1">
          <table className="w-full text-left whitespace-nowrap table-fixed min-w-[1000px]">
            <thead className="bg-neutral-800 text-neutral-400 border-b border-neutral-700 text-sm">
              <tr>
                <th className="p-4 pl-6 w-[12%] font-bold">이름</th>
                <th className="p-4 w-[12%] font-bold">학번</th>
                <th className="p-4 w-[18%] font-bold">이메일</th>
                <th className="p-4 w-[12%] font-bold">소속</th>
                <th className="p-4 w-[10%] text-center font-bold">권한</th>
                <th className="p-4 w-[13%] text-center font-bold">패널티 점수</th>
                <th className="p-4 w-[11%] text-center font-bold">대여/예약 정지</th>
                <th className="p-4 w-[12%] text-center font-bold">관리</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800/50">
              {loading ? (
                <tr><td colSpan={8} className="p-12 text-center text-neutral-500">데이터를 불러오는 중입니다...</td></tr>
              ) : paginatedUsers.length === 0 ? (
                <tr><td colSpan={8} className="p-12 text-center text-neutral-500 border border-dashed border-neutral-800 m-4 rounded-lg">검색된 사용자가 없습니다.</td></tr>
              ) : (
                paginatedUsers.map((user, idx) => {
                  const isSuspended = user.penalty_end_date && new Date(user.penalty_end_date).getTime() > Date.now();
                  const pPoints = user.calculated_penalty || 0;

                  return (
                    <tr key={user.student_id} className={`hover:bg-neutral-800/40 transition ${idx % 2 === 1 ? 'bg-neutral-950/40' : ''}`}>
                      <td className="p-4 pl-6 font-bold text-sm text-neutral-100">{user.name}</td>
                      <td className="p-4 text-sm font-medium text-neutral-300">{user.student_id || '학번없음'}</td>
                      <td className="p-4 text-sm text-neutral-400 truncate">{user.email || '-'}</td>
                      <td className="p-4 text-sm font-medium text-neutral-300">
                        {user.grade && !isNaN(parseInt(user.grade)) ? `${user.grade}학년` : (user.grade || '')} {user.class_name ? `${user.class_name}반` : ''}
                      </td>
                      <td className="p-4 text-center">
                        <button onClick={() => openModal('role', user)} className={`px-2.5 py-1 rounded text-xs font-bold border transition hover:opacity-80 ${getRoleBadge(user.role || '학생')}`}>
                          {user.role || '학생'}
                        </button>
                      </td>
                      <td className="p-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button onClick={() => openModal('penalty', user)} className={`flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md border transition ${pPoints > 0 ? 'bg-red-500/10 text-red-400 border-red-500/30 hover:bg-red-500/20' : 'bg-neutral-950 text-neutral-400 border-neutral-700 hover:bg-neutral-800'}`} title="패널티 점수 조정">
                            <AlertTriangle size={14} className={pPoints > 0 ? 'text-red-500' : 'text-neutral-500'} />
                            <span className="font-bold">{pPoints}점</span>
                          </button>
                          <button onClick={() => openHistoryModal(user)} className="p-1.5 bg-neutral-950 text-neutral-400 hover:text-blue-400 hover:bg-blue-500/10 border border-neutral-700 hover:border-blue-500/30 rounded-md transition" title="패널티 내역 확인" aria-label="패널티 내역 확인">
                            <FileText size={16} />
                          </button>
                        </div>
                      </td>
                      <td className="p-4 text-center">
                        <button onClick={() => openModal('suspend', user)} className={`flex flex-col items-center justify-center mx-auto px-2 py-1.5 rounded-md border transition min-w-0 w-full max-w-[120px] ${isSuspended ? 'bg-rose-500/10 border-rose-500/30 hover:bg-rose-500/20' : 'bg-neutral-950 border-neutral-700 hover:bg-neutral-800 text-neutral-400'}`}>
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
                      <td className="p-4 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <button onClick={() => openModal('edit', user)} className="p-2 bg-neutral-950 text-neutral-400 hover:text-blue-400 hover:bg-blue-500/10 border border-neutral-700 hover:border-blue-500/30 rounded-md transition" title="사용자 수정" aria-label="사용자 수정">
                            <Edit size={16} />
                          </button>
                          <button onClick={() => handleDeleteUser(user)} className="p-2 bg-neutral-950 text-neutral-400 hover:text-red-400 hover:bg-red-500/10 border border-neutral-700 hover:border-red-500/30 rounded-md transition" title="사용자 삭제" aria-label="사용자 삭제">
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="flex justify-between items-center p-4 bg-neutral-800/50 border-t border-neutral-700 shrink-0">
          <span className="text-xs text-neutral-500 font-medium">총 {filteredUsers.length}명</span>
          <div className="flex items-center gap-4">
            <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} aria-label="이전 페이지" className="p-1.5 rounded-md bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 transition"><ChevronLeft size={16} /></button>
            <span className="text-sm font-bold text-neutral-200">{currentPage} <span className="text-neutral-600 font-normal">/ {totalPages}</span></span>
            <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} aria-label="다음 페이지" className="p-1.5 rounded-md bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 transition"><ChevronRight size={16} /></button>
          </div>
        </div>
      </div>

      {/* ---------------------------------------------------------------------- */}
      {/* 🔥 모달 팝업들 */}
      {/* ---------------------------------------------------------------------- */}
      
      {/* 내역 확인 모달 */}
      {historyModal.show && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-neutral-900 border border-neutral-700 rounded-xl w-full max-w-md shadow-2xl flex flex-col max-h-[80vh]" onClick={e => e.stopPropagation()}>
            <div className="bg-neutral-800 p-5 flex justify-between items-center border-b border-neutral-700 rounded-t-xl">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <FileText className="text-indigo-400 w-5 h-5"/> 패널티 상세 내역
              </h3>
              <button type="button" onClick={() => setHistoryModal({ show: false, user: null, penalties: [], isLoading: false })} aria-label="닫기" className="text-neutral-400 hover:text-white transition bg-neutral-950 p-1.5 rounded-full"><X size={16} /></button>
            </div>
            <div className="p-6 overflow-y-auto custom-scrollbar flex-1">
              <div className="flex items-center justify-center gap-2 p-3 bg-neutral-950 border border-neutral-800 rounded-lg mb-4">
                <span className="text-sm font-bold text-indigo-400">{historyModal.user?.name}</span>
                <span className="text-xs text-neutral-400 font-medium">({historyModal.user?.student_id})</span>
              </div>
              
              {historyModal.isLoading ? (
                <div className="text-center py-8 text-neutral-500 text-sm">내역을 불러오는 중...</div>
              ) : historyModal.penalties.length === 0 ? (
                <div className="text-center py-8 text-neutral-500 text-sm border border-dashed border-neutral-800 rounded-lg">기록된 패널티 내역이 없습니다.</div>
              ) : (
                <div className="space-y-3">
                  {historyModal.penalties.map(p => {
                    const pts = Number(p.points) || 0;
                    const isAdd = pts > 0;
                    return (
                      <div key={p.id} className="p-4 bg-neutral-950 border border-neutral-800 rounded-lg flex flex-col gap-2">
                        <div className="flex justify-between items-start gap-2">
                          <span className="text-sm font-medium text-neutral-200 leading-snug break-keep">{p.reason}</span>
                          <span className={`shrink-0 text-xs font-bold ${isAdd ? 'text-red-400' : 'text-green-400'}`}>
                            {isAdd ? `+${pts}점` : `${pts}점`}
                          </span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-[11px] text-neutral-500 font-medium">처리일: {new Date(p.created_at).toLocaleDateString('ko-KR')}</span>
                          <button type="button" onClick={() => handleDeletePenaltyEntry(p)} className="flex items-center gap-1 px-2 py-1 text-[10px] font-bold text-neutral-500 hover:text-red-400 hover:bg-red-500/10 rounded-md transition"><Trash2 size={12} /> 삭제</button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
            <div className="p-4 bg-neutral-950 border-t border-neutral-800 flex justify-end rounded-b-xl">
              <button type="button" onClick={() => setHistoryModal({ show: false, user: null, penalties: [], isLoading: false })} className="px-5 py-2.5 bg-neutral-800 text-white text-sm font-bold rounded-md hover:bg-neutral-700 transition border border-neutral-700">닫기</button>
            </div>
          </div>
        </div>
      )}

      {actionModal.show && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <form onSubmit={handleModalSubmit} className="bg-neutral-900 border border-neutral-700 rounded-xl w-full max-w-md shadow-2xl flex flex-col" onClick={e => e.stopPropagation()}>
            
            <div className="bg-neutral-800 p-5 flex justify-between items-center border-b border-neutral-700 rounded-t-xl">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                {actionModal.type === 'add' && <><UserPlus className="text-emerald-500 w-5 h-5"/> 사용자 등록</>}
                {actionModal.type === 'edit' && <><Edit className="text-blue-500 w-5 h-5"/> 사용자 수정</>}
                {actionModal.type === 'role' && <><Shield className="text-blue-500 w-5 h-5"/> 권한 변경</>}
                {actionModal.type === 'penalty' && <><AlertTriangle className="text-red-500 w-5 h-5"/> 패널티 점수 관리</>}
                {actionModal.type === 'suspend' && <><CalendarX className="text-rose-500 w-5 h-5"/> 정지 기간 설정</>}
              </h3>
              <button type="button" onClick={closeModals} aria-label="닫기" className="text-neutral-400 hover:text-white transition bg-neutral-950 p-1.5 rounded-full"><X size={16} /></button>
            </div>

            <div className="p-6 space-y-5">
              {actionModal.user && actionModal.type !== 'edit' && (
                <div className="flex items-center justify-center gap-2 p-3 bg-neutral-950 border border-neutral-800 rounded-lg mb-2">
                  <span className="text-sm font-bold text-indigo-400">{actionModal.user.name}</span>
                  <span className="text-xs text-neutral-400 font-medium">({actionModal.user.student_id})</span>
                </div>
              )}

              {(actionModal.type === 'add' || actionModal.type === 'edit') && (
                <>
                  <div><label className="block text-xs font-bold text-neutral-400 mb-1.5">이름 *</label><input required type="text" value={userForm.name} onChange={e=>setUserForm({...userForm, name: e.target.value})} className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-3 text-sm text-white focus:outline-none focus:border-indigo-400" placeholder="홍길동" /></div>
                  
                  <div><label className="block text-xs font-bold text-neutral-400 mb-1.5">학번 *</label><input required type="text" disabled={actionModal.type === 'edit'} value={userForm.student_id} onChange={e=>setUserForm({...userForm, student_id: e.target.value})} className={`w-full bg-neutral-950 border border-neutral-700 rounded-md p-3 text-sm focus:outline-none focus:border-indigo-400 ${actionModal.type === 'edit' ? 'text-neutral-500 cursor-not-allowed' : 'text-white'}`} placeholder="2024108000" /></div>
                  
                  <div><label className="block text-xs font-bold text-neutral-400 mb-1.5">이메일 (선택)</label><input type="email" value={userForm.email} onChange={e=>setUserForm({...userForm, email: e.target.value})} className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-3 text-sm text-white focus:outline-none focus:border-indigo-400" placeholder="example@gmail.com" /></div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-neutral-400 mb-1.5">학년</label>
                      <select value={userForm.grade} onChange={e=>setUserForm({...userForm, grade: e.target.value})} className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-3 text-sm text-white focus:outline-none focus:border-indigo-400">
                        {['1','2','3','4'].map(g => <option key={g} value={g}>{g}학년</option>)}
                        <option value="조교">기타(조교 등)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-neutral-400 mb-1.5">반</label>
                      <select value={userForm.class_name} onChange={e=>setUserForm({...userForm, class_name: e.target.value})} className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-3 text-sm text-white focus:outline-none focus:border-indigo-400">
                        {['A','B','Y'].map(c => <option key={c} value={c}>{c}반</option>)}
                        <option value="">해당없음</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-neutral-400 mb-1.5">권한</label>
                    <select value={userForm.role} onChange={e=>setUserForm({...userForm, role: e.target.value})} className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-3 text-sm text-white focus:outline-none focus:border-indigo-400">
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
                      <button key={r} type="button" onClick={() => setRoleForm(r)} className={`p-3 rounded-lg border text-sm font-bold transition ${roleForm === r ? 'bg-blue-500/20 border-blue-500 text-blue-400' : 'bg-neutral-950 border-neutral-800 text-neutral-500 hover:border-neutral-600'}`}>
                        {r}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-neutral-500 mt-3 flex items-start gap-1"><ShieldAlert size={14} className="text-indigo-400 shrink-0"/> '조교' 권한 부여 시 관리자 대시보드의 모든 기능에 접근할 수 있게 됩니다.</p>
                </div>
              )}

              {actionModal.type === 'penalty' && (
                <div>
                  <label className="block text-xs font-bold text-neutral-400 mb-2">점수 조정 방식</label>
                  <div className="flex gap-2 mb-5">
                    <button type="button" onClick={() => setPenaltyForm(p => ({...p, action: 'add'}))} className={`flex-1 p-2.5 rounded-md border text-sm font-bold transition ${penaltyForm.action === 'add' ? 'bg-red-500/20 border-red-500 text-red-400' : 'bg-neutral-950 border-neutral-800 text-neutral-500 hover:border-neutral-600'}`}>+ 점수 부여</button>
                    <button type="button" onClick={() => setPenaltyForm(p => ({...p, action: 'sub'}))} className={`flex-1 p-2.5 rounded-md border text-sm font-bold transition ${penaltyForm.action === 'sub' ? 'bg-green-500/20 border-green-500 text-green-400' : 'bg-neutral-950 border-neutral-800 text-neutral-500 hover:border-neutral-600'}`}>- 점수 차감</button>
                  </div>
                  
                  <div className="mb-5">
                    <label className="block text-xs font-bold text-neutral-400 mb-2">적용할 점수 (현재: {actionModal.user?.calculated_penalty || 0}점)</label>
                    <input type="number" min="1" max="100" required value={penaltyForm.points} onChange={e=>setPenaltyForm(p => ({...p, points: parseInt(e.target.value) || 0}))} className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-3 text-center text-xl font-bold text-white focus:outline-none focus:border-red-500 transition" />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-neutral-400 mb-2">사유 (선택사항)</label>
                    <textarea 
                      value={penaltyForm.reason} 
                      onChange={e => setPenaltyForm(p => ({...p, reason: e.target.value}))} 
                      className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-3 text-sm text-white focus:outline-none focus:border-red-500 transition h-20 resize-none custom-scrollbar" 
                      placeholder="예: 사용 시간 미준수, 야간 스튜디오 미출석 등" 
                    />
                  </div>
                </div>
              )}

              {actionModal.type === 'suspend' && (
                <div>
                  <label className="block text-xs font-bold text-neutral-400 mb-2">예약/대여 정지 종료일 설정</label>
                  <input type="date" value={suspendForm} onChange={e=>setSuspendForm(e.target.value)} min={new Date().toISOString().split('T')[0]} className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-3 text-sm text-white focus:outline-none focus:border-rose-500 transition mb-3" />
                  <button type="button" onClick={() => setSuspendForm('')} className="w-full p-2.5 rounded-md border border-neutral-700 bg-neutral-900 text-neutral-400 hover:bg-neutral-800 hover:text-white transition text-xs font-bold flex items-center justify-center gap-1.5">
                    <CheckCircle size={14}/> 정지 상태 초기화 (즉시 해제)
                  </button>
                  <p className="text-[11px] text-neutral-500 mt-4 leading-relaxed">설정된 날짜의 자정(23:59)까지 학생의 모든 스튜디오/기자재 예약 권한이 차단됩니다.</p>
                </div>
              )}

            </div>

            <div className="p-4 bg-neutral-950 border-t border-neutral-800 flex justify-end gap-3 rounded-b-xl">
              <button type="button" onClick={closeModals} className="px-5 py-2.5 text-sm font-bold text-neutral-400 hover:text-white transition">취소</button>
              <button type="submit" className={`px-6 py-2.5 text-sm font-bold rounded-md transition shadow-lg active:scale-[0.97] ${actionModal.type === 'add' ? 'bg-emerald-600 text-white hover:bg-emerald-500 shadow-emerald-600/20' : 'bg-indigo-400 text-neutral-950 hover:bg-indigo-300 shadow-indigo-400/20'}`}>저장하기</button>
            </div>
          </form>
        </div>
      )}

      {/* 학기 초기화 모달 */}
      {resetModal.show && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-neutral-900 border border-neutral-700 rounded-xl w-full max-w-md shadow-2xl flex flex-col">
            <div className="bg-neutral-800 p-5 flex justify-between items-center border-b border-neutral-700 rounded-t-xl">
              <h3 className="text-lg font-bold text-red-400 flex items-center gap-2">
                <RotateCcw className="w-5 h-5" /> 학기 초기화
              </h3>
              <button type="button" onClick={closeResetModal} aria-label="닫기" className="text-neutral-400 hover:text-white transition bg-neutral-950 p-1.5 rounded-full"><X size={16} /></button>
            </div>

            {resetModal.step === 1 ? (
              <div className="p-6 space-y-4">
                <p className="text-xs text-neutral-400 border border-indigo-400/20 bg-indigo-400/5 rounded-md p-3 break-keep">
                  초기화할 항목을 선택하세요. 삭제된 데이터는 복구할 수 없습니다.
                </p>
                <div className="space-y-3">
                  {([
                    { key: 'studioRes' as const, label: '스튜디오 예약 목록', desc: '모든 스튜디오 예약 내역 삭제' },
                    { key: 'equipRentals' as const, label: '기자재 외부반출 예약 목록', desc: '모든 기자재 대여 신청 내역 삭제' },
                    { key: 'penalties' as const, label: '패널티', desc: '모든 패널티 내역 삭제 및 정지 해제' },
                    { key: 'absenceRecords' as const, label: '출석인정허가원 이력', desc: '모든 출석인정허가원 발급 이력 삭제' },
                  ]).map(({ key, label, desc }) => (
                    <label key={key} className="flex items-start gap-3 p-3.5 bg-neutral-950 border border-neutral-800 rounded-lg cursor-pointer hover:border-neutral-600 transition">
                      <input type="checkbox" checked={resetModal.items[key]} onChange={e => setResetModal(prev => ({ ...prev, items: { ...prev.items, [key]: e.target.checked } }))} className="w-4 h-4 mt-0.5 accent-red-500" />
                      <div>
                        <p className="text-sm font-bold text-neutral-200">{label}</p>
                        <p className="text-xs text-neutral-500 mt-0.5">{desc}</p>
                      </div>
                    </label>
                  ))}

                  <div className="p-3.5 bg-neutral-950 border border-neutral-800 rounded-lg">
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input type="checkbox" checked={resetModal.items.users} onChange={e => setResetModal(prev => ({ ...prev, items: { ...prev.items, users: e.target.checked } }))} className="w-4 h-4 mt-0.5 accent-red-500" />
                      <div>
                        <p className="text-sm font-bold text-neutral-200">학생 목록</p>
                        <p className="text-xs text-neutral-500 mt-0.5">선택한 학년/반 학생 계정 삭제 (조교 제외)</p>
                      </div>
                    </label>
                    {resetModal.items.users && (
                      <div className="mt-3 ml-7 flex gap-2">
                        <select value={resetModal.gradeFilter} onChange={e => setResetModal(prev => ({ ...prev, gradeFilter: e.target.value }))} className="flex-1 bg-neutral-900 border border-neutral-700 rounded-md px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500">
                          <option value="전체">학년 전체</option>
                          {['1','2','3','4'].map(g => <option key={g} value={g}>{g}학년</option>)}
                        </select>
                        <select value={resetModal.classFilter} onChange={e => setResetModal(prev => ({ ...prev, classFilter: e.target.value }))} className="flex-1 bg-neutral-900 border border-neutral-700 rounded-md px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500">
                          <option value="전체">반 전체</option>
                          {['A','B','Y'].map(c => <option key={c} value={c}>{c}반</option>)}
                        </select>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex gap-3 pt-2">
                  <button onClick={closeResetModal} className="flex-1 py-3 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-neutral-400 font-bold transition text-sm">취소</button>
                  <button disabled={!Object.values(resetModal.items).some(Boolean)} onClick={() => setResetModal(prev => ({ ...prev, step: 2 }))} className="flex-1 py-3 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold transition text-sm shadow-lg shadow-red-900/20 disabled:opacity-40 disabled:cursor-not-allowed">다음</button>
                </div>
              </div>
            ) : (
              <div className="p-6 space-y-4">
                <div className="text-center">
                  <div className="w-14 h-14 rounded-full bg-red-500/20 border border-red-500/50 flex items-center justify-center mx-auto mb-4">
                    <AlertTriangle className="w-7 h-7 text-red-500" />
                  </div>
                  <h4 className="text-lg font-bold text-white mb-2">정말로 초기화하시겠습니까?</h4>
                  <p className="text-xs text-neutral-400 break-keep">아래 항목들이 영구적으로 삭제됩니다. 이 작업은 되돌릴 수 없습니다.</p>
                </div>
                <div className="bg-neutral-950 border border-red-500/20 rounded-lg p-4 space-y-2">
                  {resetModal.items.studioRes && <p className="text-sm text-red-400 flex items-center gap-2"><X size={14}/> 스튜디오 예약 목록 전체</p>}
                  {resetModal.items.equipRentals && <p className="text-sm text-red-400 flex items-center gap-2"><X size={14}/> 기자재 외부반출 예약 목록 전체</p>}
                  {resetModal.items.users && <p className="text-sm text-red-400 flex items-center gap-2"><X size={14}/> 학생 목록 ({resetModal.gradeFilter === '전체' ? '전체 학년' : `${resetModal.gradeFilter}학년`} / {resetModal.classFilter === '전체' ? '전체 반' : `${resetModal.classFilter}반`})</p>}
                  {resetModal.items.penalties && <p className="text-sm text-red-400 flex items-center gap-2"><X size={14}/> 패널티 내역 전체 및 정지 상태 해제</p>}
                  {resetModal.items.absenceRecords && <p className="text-sm text-red-400 flex items-center gap-2"><X size={14}/> 출석인정허가원 발급 이력 전체</p>}
                </div>
                <div className="flex gap-3">
                  <button onClick={() => setResetModal(prev => ({ ...prev, step: 1 }))} className="flex-1 py-3 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-neutral-400 font-bold transition text-sm">이전</button>
                  <button onClick={handleResetSemester} disabled={resetModal.isLoading} className="flex-1 py-3 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold transition text-sm shadow-lg shadow-red-900/20 disabled:opacity-50 active:scale-[0.97]">{resetModal.isLoading ? '초기화 중...' : '초기화 실행'}</button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 커스텀 안내 창 */}
      {infoAlert.show && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 md:p-8 w-full max-w-sm shadow-2xl relative flex flex-col items-center text-center">
            <div className="w-12 h-12 bg-indigo-400/20 border border-indigo-400/50 rounded-full flex items-center justify-center mb-4 text-indigo-400">
              <Lightbulb className="w-6 h-6" />
            </div>
            <p className="text-base text-neutral-200 font-medium mb-6 break-keep whitespace-pre-line">{infoAlert.message}</p>
            <button onClick={() => setInfoAlert({ show: false, message: '' })}
              className="w-full py-3 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white font-bold transition">확인</button>
          </div>
        </div>
      )}

      {/* 커스텀 컨펌 창 */}
      {confirmAlert.show && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-6 md:p-8 w-full max-w-sm shadow-2xl relative flex flex-col items-center text-center">
            <div className={`w-14 h-14 rounded-full flex items-center justify-center mb-5 ${confirmAlert.isDanger ? 'bg-red-500/20 border-red-500/50 text-red-500' : 'bg-indigo-400/20 border-indigo-400/50 text-indigo-400'} border shadow-inner`}>
              <HelpCircle className="w-7 h-7" />
            </div>
            <h3 className="text-xl font-bold text-white mb-3">{confirmAlert.title}</h3>
            <div className="text-sm text-neutral-400 mb-8 leading-relaxed break-keep">{confirmAlert.message}</div>
            <div className="flex gap-3 w-full">
              <button onClick={() => setConfirmAlert(prev => ({ ...prev, show: false }))} className="flex-1 py-3 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-neutral-400 font-bold transition">취소</button>
              <button onClick={confirmAlert.onConfirm} className={`flex-1 py-3 rounded-lg font-bold transition shadow-lg text-white ${confirmAlert.isDanger ? 'bg-red-600 hover:bg-red-500 shadow-red-900/20' : 'bg-indigo-500 hover:bg-indigo-400 shadow-indigo-900/20'}`}>실행</button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}