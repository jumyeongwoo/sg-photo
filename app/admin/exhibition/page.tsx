"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useAdminAuth, useLogout } from '@/lib/hooks';
import { getRoleBadge, formatDateTimeClean } from '@/lib/utils';
import { FLOORS, EXHIBITION_CATEGORIES, slotTypeForCategory } from '@/lib/exhibitionLayout';
import ExhibitionFloorPlan, { FloorPlanSlot, PLAN_COLORS } from '@/components/ExhibitionFloorPlan';
import ExhibitionCatalogAdmin from '@/components/admin/ExhibitionCatalogAdmin';
import { downloadFloorPlanPng } from '@/lib/floorPlanExport';
import type { Worksheet, Row, Cell } from 'exceljs';
import {
  GraduationCap, Lightbulb, X, Users, LayoutGrid, Search, Eye, EyeOff, AlertTriangle, Plus, Trash2,
  Save, Clock, UsersRound, Ticket, BookOpen, Download, MapPin,
} from 'lucide-react';

type Participant = { student_id: string; category: string | null; team_id: string | null; is_visible: boolean };
type Tier = { min_penalty: number; start_time: string };
type PenaltyRecord = { id: number; student_id: string; reason: string; created_by: string | null; created_at: string };

const toDatetimeLocal = (iso: string | null | undefined) => {
  if (!iso) return '';
  const d = new Date(iso);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};
const fromDatetimeLocal = (local: string) => (local ? new Date(local).toISOString() : null);

// 이름 가나다순, 영문 이름은 그 뒤에 abc순 (반/학번은 보지 않음)
const isHangul = (ch: string) => /[가-힣ㄱ-ㅎ]/.test(ch);
const sortByName = <T extends { name?: string | null }>(list: T[]) => [...list].sort((a, b) => {
  const an = (a.name || '').trim(); const bn = (b.name || '').trim();
  const ak = an && isHangul(an[0]) ? 0 : 1; const bk = bn && isHangul(bn[0]) ? 0 : 1;
  if (ak !== bk) return ak - bk;
  return an.localeCompare(bn, ak === 0 ? 'ko' : 'en', { sensitivity: 'base' });
});

export default function ExhibitionAdminPage() {
  const { userInfo, isAuthLoading } = useAdminAuth();
  const handleLogout = useLogout();

  const [activeTab, setActiveTab] = useState<'students' | 'layout' | 'catalog'>('students');
  const [loading, setLoading] = useState(true);
  const [students, setStudents] = useState<any[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [penalties, setPenalties] = useState<any[]>([]);
  const [settings, setSettings] = useState<{ ticketing_end_time: string | null; tiers: Tier[] }>({ ticketing_end_time: null, tiers: [] });
  const [slots, setSlots] = useState<any[]>([]);
  const [reservations, setReservations] = useState<any[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [infoAlert, setInfoAlert] = useState<{ show: boolean; message: string }>({ show: false, message: '' });
  const [confirmModal, setConfirmModal] = useState<{ show: boolean; message: string; onConfirm: () => void }>({ show: false, message: '', onConfirm: () => {} });

  const [teamModal, setTeamModal] = useState<{ show: boolean; studentId: string; selected: string[] }>({ show: false, studentId: '', selected: [] });
  const [penaltyModal, setPenaltyModal] = useState<{ show: boolean; studentId: string; reason: string; isSaving: boolean }>({ show: false, studentId: '', reason: '', isSaving: false });
  const [slotModal, setSlotModal] = useState<FloorPlanSlot | null>(null);
  const [assignPick, setAssignPick] = useState('');

  const [endTimeLocal, setEndTimeLocal] = useState('');
  const [tiersDraft, setTiersDraft] = useState<{ min_penalty: string; start_time: string }[]>([]);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  // 입력 중인 설정(마감 시각·구간)은 첫 로드와 저장 직후에만 DB 값으로 맞춤.
  // 주기적 재조회 때마다 덮어쓰면 저장 전에 추가한 구간이 사라짐.
  const syncDraftRef = useRef(true);

  useEffect(() => {
    const anyOpen = infoAlert.show || confirmModal.show || teamModal.show || penaltyModal.show || !!slotModal;
    document.body.style.overflow = anyOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [infoAlert.show, confirmModal.show, teamModal.show, penaltyModal.show, slotModal]);

  const fetchAll = async () => {
    const [u, p, pen, s, sl, r] = await Promise.all([
      supabase.from('users').select('student_id, name, grade, class_name, role').eq('grade', '3'),
      supabase.from('exhibition_participants').select('*'),
      supabase.from('exhibition_penalties').select('*').order('created_at', { ascending: false }),
      supabase.from('exhibition_settings').select('*').eq('id', 1).maybeSingle(),
      supabase.from('exhibition_slots').select('*').order('floor').order('zone').order('slot_no'),
      supabase.from('exhibition_reservations').select('*'),
    ]);
    setStudents(sortByName(u.data || []));
    setParticipants((p.data || []) as Participant[]);
    setPenalties(pen.data || []);
    if (s.data) {
      setSettings({ ticketing_end_time: s.data.ticketing_end_time, tiers: (s.data.tiers || []) as Tier[] });
      if (syncDraftRef.current) {
        syncDraftRef.current = false;
        setEndTimeLocal(toDatetimeLocal(s.data.ticketing_end_time));
        setTiersDraft(((s.data.tiers || []) as Tier[]).map(t => ({ min_penalty: String(t.min_penalty), start_time: toDatetimeLocal(t.start_time) })));
      }
    }
    setSlots(sl.data || []);
    setReservations(r.data || []);
    setLoading(false);
  };

  useEffect(() => {
    if (!userInfo) return;
    // 구독이 붙은 뒤 첫 로드를 해야 그 사이 생긴 변경을 놓치지 않음
    const ch = supabase.channel('admin_exhibition_realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'exhibition_reservations' }, fetchAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'exhibition_participants' }, fetchAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'exhibition_slots' }, fetchAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'exhibition_settings' }, fetchAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'exhibition_penalties' }, fetchAll)
      .subscribe(status => { if (status === 'SUBSCRIBED') fetchAll(); });
    const fallback = setTimeout(() => fetchAll(), 2500);
    // 실시간 이벤트 유실 대비 폴링
    const poll = setInterval(() => { if (document.visibilityState === 'visible') fetchAll(); }, 5000);
    return () => { clearTimeout(fallback); clearInterval(poll); supabase.removeChannel(ch); };
  }, [userInfo]);

  const participantMap = useMemo(() => new Map(participants.map(p => [p.student_id, p])), [participants]);
  const studentMap = useMemo(() => new Map(students.map(s => [s.student_id, s])), [students]);
  const penaltyCount = useMemo(() => {
    const m = new Map<string, number>();
    penalties.forEach(p => m.set(p.student_id, (m.get(p.student_id) || 0) + 1));
    return m;
  }, [penalties]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return students;
    return students.filter(s => s.name?.toLowerCase().includes(q) || s.student_id.includes(q));
  }, [students, searchQuery]);

  const getParticipant = (studentId: string): Participant => participantMap.get(studentId) || { student_id: studentId, category: null, team_id: null, is_visible: false };

  const upsertParticipants = async (rows: Partial<Participant>[]) => {
    const payload = rows.map(r => ({ ...getParticipant(r.student_id!), ...r, updated_at: new Date().toISOString() }));
    const { error } = await supabase.from('exhibition_participants').upsert(payload, { onConflict: 'student_id' });
    if (error) { setInfoAlert({ show: true, message: `저장에 실패했습니다.\n${error.message}` }); return false; }
    await fetchAll();
    return true;
  };

  const handleCategoryChange = async (studentId: string, category: string) => {
    const current = getParticipant(studentId);
    const patch: Partial<Participant> = { student_id: studentId, category: category || null };
    // 영상(팀)이 아니게 되면 팀에서도 빠짐
    if (category !== '영상(팀)' && current.team_id) patch.team_id = null;
    await upsertParticipants([patch]);
    if (category === '영상(팀)') openTeamModal(studentId);
  };

  const handleVisibility = (studentId: string, isVisible: boolean) => upsertParticipants([{ student_id: studentId, is_visible: isVisible }]);

  const handleBulkVisibility = (isVisible: boolean) => {
    setConfirmModal({
      show: true,
      message: `3학년 전체 ${students.length}명의 졸업전시 메뉴를 ${isVisible ? '공개' : '비공개'}로 설정할까요?`,
      onConfirm: async () => {
        await upsertParticipants(students.map(s => ({ student_id: s.student_id, is_visible: isVisible })));
        setConfirmModal(prev => ({ ...prev, show: false }));
      },
    });
  };

  const teammatesOf = (studentId: string) => {
    const p = participantMap.get(studentId);
    if (!p?.team_id) return [];
    return participants.filter(x => x.team_id === p.team_id && x.student_id !== studentId);
  };

  const openTeamModal = (studentId: string) => {
    setTeamModal({ show: true, studentId, selected: teammatesOf(studentId).map(t => t.student_id) });
  };

  const saveTeam = async () => {
    const self = getParticipant(teamModal.studentId);
    const teamId = self.team_id || crypto.randomUUID();
    const previous = teammatesOf(teamModal.studentId).map(t => t.student_id);
    const removed = previous.filter(id => !teamModal.selected.includes(id));
    const rows: Partial<Participant>[] = [
      { student_id: teamModal.studentId, team_id: teamId, category: '영상(팀)' },
      ...teamModal.selected.map(id => ({ student_id: id, team_id: teamId, category: '영상(팀)' })),
      ...removed.map(id => ({ student_id: id, team_id: null })),
    ];
    const ok = await upsertParticipants(rows);
    if (ok) setTeamModal({ show: false, studentId: '', selected: [] });
  };

  const addPenalty = async () => {
    if (!penaltyModal.reason.trim()) { setInfoAlert({ show: true, message: '페널티 사유를 입력해주세요.' }); return; }
    setPenaltyModal(prev => ({ ...prev, isSaving: true }));
    const { error } = await supabase.from('exhibition_penalties').insert({ student_id: penaltyModal.studentId, reason: penaltyModal.reason.trim(), created_by: userInfo?.name || null });
    setPenaltyModal(prev => ({ ...prev, isSaving: false, reason: '' }));
    if (error) { setInfoAlert({ show: true, message: `페널티 부여에 실패했습니다.\n${error.message}` }); return; }
    fetchAll();
  };

  // 페널티 1회 이상인 학생만 사유와 함께 엑셀로 내려받기
  const [exportingPenalties, setExportingPenalties] = useState(false);
  const handleExportPenalties = async () => {
    const byStudent = new Map<string, PenaltyRecord[]>();
    (penalties as PenaltyRecord[]).forEach(p => { if (!byStudent.has(p.student_id)) byStudent.set(p.student_id, []); byStudent.get(p.student_id)!.push(p); });
    if (byStudent.size === 0) { setInfoAlert({ show: true, message: '페널티를 받은 학생이 없습니다.' }); return; }
    setExportingPenalties(true);
    try {
      const ExcelJS = (await import('exceljs')).default;
      const wb = new ExcelJS.Workbook();
      const pad = (n: number) => String(n).padStart(2, '0');
      const fmt = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
      const nameOf = (id: string) => studentMap.get(id)?.name || '';
      // 횟수 많은 순 → 학번 순. 각 학생의 사유는 오래된 것부터
      const rows = [...byStudent.entries()]
        .map(([id, list]) => ({ id, list: [...list].sort((a, b) => a.created_at.localeCompare(b.created_at)) }))
        .sort((a, b) => b.list.length - a.list.length || a.id.localeCompare(b.id));

      const header = (ws: Worksheet) => {
        const r = ws.getRow(1);
        r.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        r.alignment = { vertical: 'middle', horizontal: 'center' };
        r.height = 22;
        r.eachCell((c: Cell) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF27272A' } }; });
        ws.views = [{ state: 'frozen', ySplit: 1 }];
      };
      const border = (ws: Worksheet) => ws.eachRow((row: Row) => row.eachCell((c: Cell) => { c.border = { top: { style: 'thin', color: { argb: 'FFD4D4D8' } }, bottom: { style: 'thin', color: { argb: 'FFD4D4D8' } }, left: { style: 'thin', color: { argb: 'FFD4D4D8' } }, right: { style: 'thin', color: { argb: 'FFD4D4D8' } } }; }));

      const summary = wb.addWorksheet('페널티 요약');
      summary.columns = [
        { header: '번호', key: 'no', width: 6 },
        { header: '학번', key: 'id', width: 14 },
        { header: '이름', key: 'name', width: 10 },
        { header: '분야', key: 'cat', width: 12 },
        { header: '횟수', key: 'count', width: 7 },
        { header: '사유', key: 'reasons', width: 60 },
      ];
      rows.forEach((r, i) => {
        const row = summary.addRow({
          no: i + 1, id: r.id, name: nameOf(r.id), cat: participantMap.get(r.id)?.category || '', count: r.list.length,
          reasons: r.list.map((p, j) => `${j + 1}. ${p.reason} (${fmt(p.created_at).slice(0, 10)})`).join('\n'),
        });
        row.alignment = { vertical: 'middle', wrapText: true };
        ['no', 'id', 'name', 'cat', 'count'].forEach(k => { row.getCell(k).alignment = { vertical: 'middle', horizontal: 'center' }; });
      });
      header(summary); border(summary);

      const detail = wb.addWorksheet('상세 내역');
      detail.columns = [
        { header: '학번', key: 'id', width: 14 },
        { header: '이름', key: 'name', width: 10 },
        { header: '차수', key: 'nth', width: 7 },
        { header: '사유', key: 'reason', width: 45 },
        { header: '부여자', key: 'by', width: 12 },
        { header: '부여 일시', key: 'at', width: 18 },
      ];
      rows.forEach(r => r.list.forEach((p, j) => {
        const row = detail.addRow({ id: r.id, name: nameOf(r.id), nth: `${j + 1}회`, reason: p.reason, by: p.created_by || '', at: fmt(p.created_at) });
        row.alignment = { vertical: 'middle', wrapText: true };
        ['id', 'name', 'nth', 'by', 'at'].forEach(k => { row.getCell(k).alignment = { vertical: 'middle', horizontal: 'center' }; });
      }));
      header(detail); border(detail);

      const buffer = await wb.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const now = new Date();
      a.download = `졸업전시_페널티_${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}.xlsx`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      console.error(e);
      setInfoAlert({ show: true, message: '엑셀 파일을 만드는 중 오류가 발생했습니다.' });
    } finally {
      setExportingPenalties(false);
    }
  };

  const deletePenalty = async (id: number) => {
    await supabase.from('exhibition_penalties').delete().eq('id', id);
    fetchAll();
  };

  const saveSettings = async () => {
    const tiers: Tier[] = [];
    for (const t of tiersDraft) {
      if (t.min_penalty === '' || !t.start_time) { setInfoAlert({ show: true, message: '시작 시간 구간의 페널티 횟수와 시작 시간을 모두 입력해주세요.' }); return; }
      tiers.push({ min_penalty: Number(t.min_penalty), start_time: fromDatetimeLocal(t.start_time)! });
    }
    tiers.sort((a, b) => a.min_penalty - b.min_penalty);
    if (new Set(tiers.map(t => t.min_penalty)).size !== tiers.length) { setInfoAlert({ show: true, message: '같은 페널티 횟수의 구간이 중복되어 있습니다.' }); return; }
    if (tiers.length > 0 && tiers[0].min_penalty !== 0) { setInfoAlert({ show: true, message: '페널티 0회 구간은 반드시 있어야 합니다.' }); return; }
    setIsSavingSettings(true);
    const { error } = await supabase.from('exhibition_settings').upsert({ id: 1, ticketing_end_time: fromDatetimeLocal(endTimeLocal), tiers, updated_at: new Date().toISOString() });
    setIsSavingSettings(false);
    if (error) { setInfoAlert({ show: true, message: `설정 저장에 실패했습니다.\n${error.message}` }); return; }
    setInfoAlert({ show: true, message: '자리 선점 설정이 저장되었습니다.' });
    syncDraftRef.current = true;
    fetchAll();
  };

  const updateSlot = async (slotId: number, patch: { slot_type?: 'photo' | 'video'; is_active?: boolean }) => {
    const { error } = await supabase.from('exhibition_slots').update(patch).eq('id', slotId);
    if (error) { setInfoAlert({ show: true, message: `자리 수정에 실패했습니다.\n${error.message}` }); return; }
    await fetchAll();
    setSlotModal(prev => (prev ? { ...prev, ...patch } : prev));
  };

  const cancelSlotReservations = (slot: FloorPlanSlot) => {
    setConfirmModal({
      show: true,
      message: `${slot.label} 자리의 예약(${slot.reservations.map(r => r.name || r.student_id).join(', ')})을 취소할까요?`,
      onConfirm: async () => {
        await supabase.from('exhibition_reservations').delete().eq('slot_id', slot.id);
        setConfirmModal(prev => ({ ...prev, show: false }));
        setSlotModal(null);
        fetchAll();
      },
    });
  };

  const reservedIds = useMemo(() => new Set(reservations.map(r => r.student_id)), [reservations]);
  // 자리 모달의 배정 후보: 아직 자리가 없는 3학년
  const assignCandidates = useMemo(() => students.filter(s => !reservedIds.has(s.student_id)), [students, reservedIds]);

  const assignStudent = (slot: FloorPlanSlot, studentId: string) => {
    if (!studentId) return;
    const part = getParticipant(studentId);
    const members = part.category === '영상(팀)' && part.team_id
      ? participants.filter(p => p.team_id === part.team_id).map(p => p.student_id)
      : [studentId];
    const already = members.filter(m => reservedIds.has(m));
    if (already.length > 0) {
      setInfoAlert({ show: true, message: `이미 자리가 있는 학생이 있어 배정할 수 없습니다.\n${already.map(m => studentMap.get(m)?.name || m).join(', ')}` });
      return;
    }
    const nameOf = (id: string) => studentMap.get(id)?.name || id;
    const needType = slotTypeForCategory(part.category);
    const mismatch = needType && needType !== slot.slot_type;
    const lines = [
      `${slot.label} 자리에 ${members.map(nameOf).join(', ')} 학생을 배정할까요?`,
      members.length > 1 ? '(영상 팀이라 팀원 전원이 함께 등록됩니다)' : '',
      !part.category ? '※ 분야가 아직 설정되지 않은 학생입니다.' : '',
      mismatch ? `※ 분야(${part.category})와 자리 종류(${slot.slot_type === 'video' ? '영상' : '사진'})가 다릅니다.` : '',
    ].filter(Boolean);
    setConfirmModal({
      show: true,
      message: lines.join('\n'),
      onConfirm: async () => {
        setConfirmModal(prev => ({ ...prev, show: false }));
        const { error } = await supabase.from('exhibition_reservations').insert(members.map(m => ({ slot_id: slot.id, student_id: m, reserved_by: userInfo?.rawStudentId || null })));
        if (error) { setInfoAlert({ show: true, message: `배정에 실패했습니다.\n${error.message}` }); return; }
        setSlotModal(null);
        setAssignPick('');
        fetchAll();
      },
    });
  };

  const floorPlanSlots = useMemo<FloorPlanSlot[]>(() => slots.map(s => ({
    ...s,
    reservations: reservations.filter(r => r.slot_id === s.id).map(r => ({ student_id: r.student_id, name: studentMap.get(r.student_id)?.name })),
  })), [slots, reservations, studentMap]);

  const totalReserved = useMemo(() => floorPlanSlots.filter(s => s.reservations.length > 0).length, [floorPlanSlots]);

  // 학생별 선점 자리 (참여 학생 목록 표시용)
  const slotByStudent = useMemo(() => {
    const m = new Map<string, FloorPlanSlot>();
    floorPlanSlots.forEach(sl => sl.reservations.forEach(r => m.set(r.student_id, sl)));
    return m;
  }, [floorPlanSlots]);
  const reservedStudentCount = useMemo(() => students.filter(s => slotByStudent.has(s.student_id)).length, [students, slotByStudent]);

  // 층별 배치도 이미지 다운로드
  const floorSvgRefs = useRef<Record<number, SVGSVGElement | null>>({});
  const [downloadingFloor, setDownloadingFloor] = useState<string | null>(null);
  const handleDownloadFloor = async (floor: number, title: string, theme: 'dark' | 'light' = 'dark') => {
    const svg = floorSvgRefs.current[floor];
    if (!svg) return;
    const floorSlots = floorPlanSlots.filter(sl => sl.floor === floor);
    const taken = floorSlots.filter(sl => sl.reservations.length > 0).length;
    const active = floorSlots.filter(sl => sl.is_active).length;
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}`;
    setDownloadingFloor(`${floor}-${theme}`);
    try {
      await downloadFloorPlanPng(svg, {
        theme,
        filename: `졸업전시_배치도_${title}${theme === 'light' ? '_화이트' : ''}_${stamp}.png`,
        title: `졸업전시 배치도 · ${title}`,
        subtitle: `선점 ${taken} / ${active}자리 · ${now.toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short', hour12: false })} 기준`,
      });
    } catch (err) {
      setInfoAlert({ show: true, message: err instanceof Error ? err.message : '이미지를 저장하지 못했습니다.' });
    } finally {
      setDownloadingFloor(null);
    }
  };

  if (isAuthLoading) return null;

  return (
    <div className="w-full p-4 md:p-8 font-sans">
      {infoAlert.show && (
        <div className="fixed inset-0 z-[160] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 md:p-8 w-full max-w-sm shadow-2xl flex flex-col items-center text-center">
            <div className="w-12 h-12 bg-neutral-800 border border-neutral-700 rounded-full flex items-center justify-center mb-4"><Lightbulb className="w-6 h-6 text-indigo-400" /></div>
            <p className="text-base text-neutral-200 font-medium mb-8 break-keep whitespace-pre-wrap">{infoAlert.message}</p>
            <button onClick={() => setInfoAlert({ show: false, message: '' })} className="w-full py-3 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white font-bold transition">확인</button>
          </div>
        </div>
      )}

      {confirmModal.show && (
        <div className="fixed inset-0 z-[160] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 md:p-8 w-full max-w-sm shadow-2xl flex flex-col items-center text-center">
            <div className="w-12 h-12 bg-neutral-800 border border-neutral-700 rounded-full flex items-center justify-center mb-4 text-xl">❓</div>
            <p className="text-base text-neutral-200 font-medium mb-8 break-keep whitespace-pre-wrap">{confirmModal.message}</p>
            <div className="flex gap-3 w-full">
              <button onClick={() => setConfirmModal(prev => ({ ...prev, show: false }))} className="flex-1 py-3 rounded-lg bg-neutral-950 border border-neutral-800 text-neutral-400 font-bold hover:bg-neutral-800 transition">아니요</button>
              <button onClick={confirmModal.onConfirm} className="flex-1 py-3 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white font-bold transition">예</button>
            </div>
          </div>
        </div>
      )}

      {teamModal.show && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 w-full max-w-md shadow-2xl relative max-h-[85vh] flex flex-col">
            <button onClick={() => setTeamModal({ show: false, studentId: '', selected: [] })} aria-label="닫기" className="absolute top-4 right-4 text-neutral-400 hover:text-white transition"><X className="w-5 h-5" /></button>
            <h3 className="text-lg font-bold text-neutral-100 flex items-center gap-2 mb-1"><UsersRound className="w-5 h-5 text-blue-400" /> 영상 팀원 지정</h3>
            <p className="text-xs text-neutral-500 mb-4">
              <span className="text-neutral-200 font-bold">{studentMap.get(teamModal.studentId)?.name}</span>({teamModal.studentId}) 학생과 같은 팀인 학생을 선택하세요. 선택한 학생은 분야가 영상(팀)으로 함께 바뀌고, 한 명이 자리를 선점하면 전원이 같은 자리로 등록됩니다.
            </p>
            <div className="overflow-y-auto custom-scrollbar flex-1 space-y-1.5 pr-1">
              {students.filter(s => s.student_id !== teamModal.studentId).map(s => {
                const checked = teamModal.selected.includes(s.student_id);
                const p = getParticipant(s.student_id);
                const inOtherTeam = !!p.team_id && p.team_id !== getParticipant(teamModal.studentId).team_id && !checked;
                return (
                  <label key={s.student_id} className={`flex items-center justify-between gap-3 p-3 rounded-lg border cursor-pointer transition ${checked ? 'bg-blue-500/10 border-blue-500/40' : 'bg-neutral-950 border-neutral-800 hover:border-neutral-700'} ${inOtherTeam ? 'opacity-50' : ''}`}>
                    <div className="flex items-center gap-3">
                      <input type="checkbox" checked={checked} disabled={inOtherTeam} onChange={e => setTeamModal(prev => ({ ...prev, selected: e.target.checked ? [...prev.selected, s.student_id] : prev.selected.filter(id => id !== s.student_id) }))} className="w-4 h-4 accent-blue-500" />
                      <span className="text-sm font-bold text-neutral-200">{s.name}</span>
                      <span className="text-xs text-neutral-500">{s.student_id} · {s.class_name}반</span>
                    </div>
                    {inOtherTeam && <span className="text-[10px] text-amber-400 font-bold shrink-0">다른 팀</span>}
                  </label>
                );
              })}
            </div>
            <div className="flex gap-3 mt-5">
              <button onClick={() => setTeamModal({ show: false, studentId: '', selected: [] })} className="flex-1 py-3 rounded-lg bg-neutral-950 border border-neutral-800 text-neutral-400 font-bold hover:bg-neutral-800 transition">취소</button>
              <button onClick={saveTeam} className="flex-1 py-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold transition">팀 저장 ({teamModal.selected.length + 1}명)</button>
            </div>
          </div>
        </div>
      )}

      {penaltyModal.show && (() => {
        const list = penalties.filter(p => p.student_id === penaltyModal.studentId);
        return (
          <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
            <div className="bg-neutral-900 border border-red-500/30 rounded-xl p-6 w-full max-w-md shadow-2xl relative max-h-[85vh] flex flex-col">
              <button onClick={() => setPenaltyModal({ show: false, studentId: '', reason: '', isSaving: false })} aria-label="닫기" className="absolute top-4 right-4 text-neutral-400 hover:text-white transition"><X className="w-5 h-5" /></button>
              <h3 className="text-lg font-bold text-neutral-100 flex items-center gap-2 mb-1"><AlertTriangle className="w-5 h-5 text-red-500" /> 졸업전시 페널티</h3>
              <p className="text-xs text-neutral-500 mb-4"><span className="text-neutral-200 font-bold">{studentMap.get(penaltyModal.studentId)?.name}</span>({penaltyModal.studentId}) · 스튜디오 페널티와는 별개로 관리되며, 횟수에 따라 선점 시작 시각이 달라집니다.</p>
              <div className="flex gap-2 mb-4">
                <input value={penaltyModal.reason} onChange={e => setPenaltyModal(prev => ({ ...prev, reason: e.target.value }))} onKeyDown={e => { if (e.key === 'Enter') addPenalty(); }} placeholder="페널티 사유 (예: 회의 불참)" className="flex-1 bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2.5 text-sm text-neutral-200 focus:outline-none focus:border-red-500/50" />
                <button onClick={addPenalty} disabled={penaltyModal.isSaving} className="px-4 py-2.5 bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white text-sm font-bold rounded-lg transition flex items-center gap-1.5"><Plus className="w-4 h-4" /> 부여</button>
              </div>
              <div className="overflow-y-auto custom-scrollbar flex-1 space-y-2 pr-1">
                {list.length === 0 ? <div className="py-8 text-center text-sm text-neutral-500 border border-dashed border-neutral-800 rounded-lg">부여된 페널티가 없습니다.</div> : list.map(p => (
                  <div key={p.id} className="flex items-start justify-between gap-3 p-3 bg-neutral-950 border border-neutral-800 rounded-lg">
                    <div className="min-w-0">
                      <p className="text-sm text-neutral-200 font-medium break-keep">{p.reason}</p>
                      <p className="text-[11px] text-neutral-500 mt-1">{formatDateTimeClean(p.created_at)}{p.created_by ? ` · ${p.created_by}` : ''}</p>
                    </div>
                    <button onClick={() => deletePenalty(p.id)} className="shrink-0 p-1.5 text-neutral-500 hover:text-red-400 hover:bg-red-500/10 rounded transition" aria-label="삭제"><Trash2 className="w-4 h-4" /></button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        );
      })()}

      {slotModal && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => { setSlotModal(null); setAssignPick(''); }}>
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 w-full max-w-sm shadow-2xl relative" onClick={e => e.stopPropagation()}>
            <button onClick={() => setSlotModal(null)} aria-label="닫기" className="absolute top-4 right-4 text-neutral-400 hover:text-white transition"><X className="w-5 h-5" /></button>
            <h3 className={`text-3xl font-extrabold tracking-tight mb-1 ${slotModal.slot_type === 'video' ? 'text-blue-400' : 'text-rose-400'}`}>{slotModal.label}</h3>
            <p className="text-xs text-neutral-500 mb-5">{slotModal.floor}층 · {slotModal.zone} 구역</p>
            <div className="space-y-4">
              <div>
                <p className="text-xs font-bold text-neutral-500 mb-2">자리 종류</p>
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={() => updateSlot(slotModal.id, { slot_type: 'photo' })} className={`py-2.5 rounded-lg text-sm font-bold border transition ${slotModal.slot_type === 'photo' ? 'bg-[#e8334a]/20 border-[#e8334a]/60 text-[#ff8a98]' : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:border-neutral-700'}`}>사진 (빨강)</button>
                  <button onClick={() => updateSlot(slotModal.id, { slot_type: 'video' })} className={`py-2.5 rounded-lg text-sm font-bold border transition ${slotModal.slot_type === 'video' ? 'bg-[#2f6bff]/20 border-[#2f6bff]/60 text-[#8fb0ff]' : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:border-neutral-700'}`}>영상 (파랑)</button>
                </div>
              </div>
              <label className="flex items-center justify-between p-3 bg-neutral-950 border border-neutral-800 rounded-lg cursor-pointer">
                <span className="text-sm font-bold text-neutral-300">사용하는 자리 (끄면 회색 점선으로 막힘)</span>
                <input type="checkbox" checked={slotModal.is_active} onChange={e => updateSlot(slotModal.id, { is_active: e.target.checked })} className="w-4 h-4 accent-indigo-500" />
              </label>
              <div>
                <p className="text-xs font-bold text-neutral-500 mb-2">예약 현황</p>
                {slotModal.reservations.length === 0 ? (
                  <div className="space-y-2">
                    <div className="py-3 text-center text-sm text-neutral-500 border border-dashed border-neutral-800 rounded-lg">비어 있음</div>
                    <div className="flex gap-2">
                      <select value={assignPick} onChange={e => setAssignPick(e.target.value)} className="flex-1 min-w-0 bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2.5 text-sm text-neutral-200 focus:outline-none focus:border-indigo-500">
                        <option value="">학생 직접 배정...</option>
                        {assignCandidates.map(s => {
                          const cat = getParticipant(s.student_id).category;
                          return <option key={s.student_id} value={s.student_id}>{s.name} ({s.student_id}){cat ? ` · ${cat}` : ' · 분야 미설정'}</option>;
                        })}
                      </select>
                      <button onClick={() => assignStudent(slotModal, assignPick)} disabled={!assignPick} className="shrink-0 px-4 py-2.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 disabled:opacity-40 text-white text-sm font-bold transition">배정</button>
                    </div>
                    <p className="text-[11px] text-neutral-500 break-keep">영상(팀) 학생을 배정하면 팀원 전원이 함께 등록됩니다. 선점 시간과 관계없이 바로 배정돼요.</p>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {slotModal.reservations.map(r => (
                      <div key={r.student_id} className="flex items-center justify-between p-2.5 bg-neutral-950 border border-neutral-800 rounded-lg text-sm"><span className="font-bold text-neutral-200">{r.name || r.student_id}</span><span className="text-xs text-neutral-500">{r.student_id}</span></div>
                    ))}
                    <button onClick={() => cancelSlotReservations(slotModal)} className="w-full mt-2 py-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm font-bold hover:bg-red-500/20 transition">예약 취소</button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-neutral-800 gap-4">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-neutral-100 flex items-center gap-2"><GraduationCap className="w-6 h-6 text-indigo-400" /> 졸업전시 관리</h2>
          <p className="text-xs md:text-sm text-neutral-400 mt-1">3학년 전시 참여 학생의 분야·팀·메뉴 공개 여부와 전시 자리 선점, 도록 작업 파일을 관리합니다.</p>
        </div>
        <div className="flex items-center space-x-3 w-full lg:w-auto justify-between lg:justify-end">
          <Link href="/" onClick={() => sessionStorage.setItem('viewAsStudent', 'true')} className="px-3 md:px-4 py-2 text-xs md:text-sm font-bold text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 rounded-lg transition shrink-0 flex items-center gap-1.5 shadow-sm"><GraduationCap className="w-4 h-4" /><span>학생</span></Link>
          <div className="bg-neutral-900 border border-neutral-800 px-3 md:px-4 py-2 rounded-lg flex items-center space-x-3 truncate shadow-sm">
            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getRoleBadge(userInfo?.role || '조교')}`}>{userInfo?.role || '조교'}</span>
            <span className="text-xs md:text-sm font-medium text-neutral-300 truncate">{userInfo ? <>{userInfo.prefix}<span className="font-bold text-neutral-100">{userInfo.name}</span>{userInfo.studentId}</> : '사용자'}</span>
          </div>
          <button onClick={handleLogout} className="px-3 md:px-4 py-2 text-xs md:text-sm font-medium text-neutral-400 hover:text-red-400 rounded-lg hover:bg-neutral-800 transition shrink-0">로그아웃</button>
        </div>
      </header>

      <div className="flex gap-2 mb-6 max-w-5xl">
        <button onClick={() => setActiveTab('students')} className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg text-sm font-bold border transition ${activeTab === 'students' ? 'bg-indigo-500 border-indigo-500 text-white shadow-sm' : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:border-neutral-700 hover:text-neutral-200'}`}><Users className="w-4 h-4" /> 전시 참여 학생 관리</button>
        <button onClick={() => setActiveTab('layout')} className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg text-sm font-bold border transition ${activeTab === 'layout' ? 'bg-indigo-500 border-indigo-500 text-white shadow-sm' : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:border-neutral-700 hover:text-neutral-200'}`}><LayoutGrid className="w-4 h-4" /> 전시 배치 관리</button>
        <button onClick={() => setActiveTab('catalog')} className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg text-sm font-bold border transition ${activeTab === 'catalog' ? 'bg-indigo-500 border-indigo-500 text-white shadow-sm' : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:border-neutral-700 hover:text-neutral-200'}`}><BookOpen className="w-4 h-4" /> 도록 관리</button>
      </div>

      {loading ? <div className="p-12 text-center text-neutral-500">데이터를 불러오는 중입니다...</div> : activeTab === 'catalog' ? (
        <ExhibitionCatalogAdmin
          students={students}
          participants={participants}
          notify={message => setInfoAlert({ show: true, message })}
          confirm={(message, onConfirm) => setConfirmModal({ show: true, message, onConfirm: async () => { setConfirmModal(prev => ({ ...prev, show: false })); await onConfirm(); } })}
        />
      ) : activeTab === 'students' ? (
        <div className="max-w-5xl space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="이름, 학번 검색" className="w-full bg-neutral-900 border border-neutral-800 rounded-lg pl-9 pr-3 py-2.5 text-sm text-neutral-200 focus:outline-none focus:border-indigo-400" />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button onClick={handleExportPenalties} disabled={exportingPenalties} className="px-3 py-2 text-xs font-bold rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 hover:bg-red-500/20 disabled:opacity-50 transition flex items-center gap-1.5"><Download className={`w-3.5 h-3.5 ${exportingPenalties ? 'animate-pulse' : ''}`} /> {exportingPenalties ? '만드는 중...' : `페널티 엑셀 (${penaltyCount.size}명)`}</button>
              <span className="text-xs text-neutral-500 mr-1 ml-1">메뉴 공개 일괄</span>
              <button onClick={() => handleBulkVisibility(true)} className="px-3 py-2 text-xs font-bold rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20 transition flex items-center gap-1.5"><Eye className="w-3.5 h-3.5" /> 전체 공개</button>
              <button onClick={() => handleBulkVisibility(false)} className="px-3 py-2 text-xs font-bold rounded-lg bg-neutral-800 border border-neutral-700 text-neutral-300 hover:bg-neutral-700 transition flex items-center gap-1.5"><EyeOff className="w-3.5 h-3.5" /> 전체 비공개</button>
            </div>
          </div>
          <p className="text-[11px] text-neutral-500">3학년으로 설정된 학생만 표시됩니다 ({students.length}명, 자리 선점 {reservedStudentCount}명). 조교 권한은 설정과 관계없이 학생 페이지에서 졸업전시 메뉴가 항상 보입니다.</p>

          <div className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden">
            <div className="hidden md:grid grid-cols-[1.3fr_1.2fr_1.3fr_1fr_0.8fr_0.9fr] gap-3 px-4 py-3 text-[11px] font-bold text-neutral-500 border-b border-neutral-800 bg-neutral-950/60">
              <span>학생</span><span>분야</span><span>팀</span><span>선점 자리</span><span>전시 페널티</span><span className="text-right">메뉴 공개</span>
            </div>
            {filteredStudents.length === 0 ? <div className="p-10 text-center text-sm text-neutral-500">표시할 학생이 없습니다.</div> : filteredStudents.map(s => {
              const p = getParticipant(s.student_id);
              const mates = teammatesOf(s.student_id);
              const count = penaltyCount.get(s.student_id) || 0;
              const isStaff = s.role === '조교' || s.role === '근로학생';
              return (
                <div key={s.student_id} className="grid grid-cols-1 md:grid-cols-[1.3fr_1.2fr_1.3fr_1fr_0.8fr_0.9fr] gap-3 px-4 py-3 border-b border-neutral-800/70 last:border-b-0 items-center hover:bg-neutral-950/40 transition">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2"><span className="text-sm font-bold text-neutral-100 truncate">{s.name}</span>{isStaff && <span className={`px-1.5 py-0.5 text-[10px] font-bold rounded border ${getRoleBadge(s.role)}`}>{s.role}</span>}</div>
                    <p className="text-[11px] text-neutral-500">{s.student_id} · {s.class_name ? `${s.class_name}반` : '반 미설정'}</p>
                  </div>
                  <div>
                    <select value={p.category || ''} onChange={e => handleCategoryChange(s.student_id, e.target.value)} className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-2.5 py-2 text-xs text-neutral-200 focus:outline-none focus:border-indigo-400">
                      <option value="">분야 미설정</option>
                      {EXHIBITION_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div className="min-w-0 text-xs">
                    {p.category === '영상(팀)' ? (
                      <button onClick={() => openTeamModal(s.student_id)} className="w-full text-left px-2.5 py-2 rounded-lg bg-blue-500/10 border border-blue-500/30 text-blue-300 hover:bg-blue-500/20 transition truncate">
                        {mates.length === 0 ? '팀원 지정하기' : `팀원: ${mates.map(m => studentMap.get(m.student_id)?.name || m.student_id).join(', ')}`}
                      </button>
                    ) : <span className="text-neutral-600">—</span>}
                  </div>
                  <div className="min-w-0">
                    {(() => {
                      const mySlot = slotByStudent.get(s.student_id);
                      if (!mySlot) return <span className="text-xs text-neutral-600">미선점</span>;
                      const color = mySlot.slot_type === 'video' ? PLAN_COLORS.video : PLAN_COLORS.photo;
                      return (
                        <button onClick={() => setSlotModal(mySlot)} title="자리 정보 열기" className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-extrabold transition hover:brightness-125" style={{ color, borderColor: `${color}66`, backgroundColor: `${color}1a` }}>
                          <MapPin className="w-3.5 h-3.5" /> {mySlot.label} <span className="font-medium text-neutral-400">{mySlot.floor}층</span>
                        </button>
                      );
                    })()}
                  </div>
                  <div>
                    <button onClick={() => setPenaltyModal({ show: true, studentId: s.student_id, reason: '', isSaving: false })} className={`px-2.5 py-2 rounded-lg text-xs font-bold border transition flex items-center gap-1.5 ${count > 0 ? 'bg-red-500/10 border-red-500/30 text-red-400 hover:bg-red-500/20' : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:border-neutral-700'}`}><AlertTriangle className="w-3.5 h-3.5" /> {count}회</button>
                  </div>
                  <div className="flex md:justify-end">
                    <button onClick={() => handleVisibility(s.student_id, !p.is_visible)} className={`px-3 py-2 rounded-lg text-xs font-bold border transition flex items-center gap-1.5 ${p.is_visible ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' : 'bg-neutral-950 border-neutral-800 text-neutral-500 hover:border-neutral-700'}`}>
                      {p.is_visible ? <><Eye className="w-3.5 h-3.5" /> 공개</> : <><EyeOff className="w-3.5 h-3.5" /> 비공개</>}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="max-w-5xl space-y-6">
          <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 md:p-6">
            <h3 className="text-base font-bold text-neutral-200 flex items-center gap-2 mb-1"><Ticket className="w-5 h-5 text-indigo-400" /> 자리 선점 설정</h3>
            <p className="text-xs text-neutral-500 mb-5">종료 시간은 전체 공통이고, 시작 시간은 졸업전시 페널티 횟수 구간별로 다르게 둘 수 있어요. 학생은 본인 페널티 횟수 이하인 구간 중 가장 큰 구간의 시작 시간이 적용됩니다.</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="text-xs font-bold text-neutral-400 mb-2 block">선점 마감 시각</label>
                <input type="datetime-local" value={endTimeLocal} onChange={e => setEndTimeLocal(e.target.value)} className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2.5 text-sm text-neutral-200 focus:outline-none focus:border-indigo-400" />
              </div>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-bold text-neutral-400">페널티 횟수별 시작 시간</label>
                  <button onClick={() => setTiersDraft(prev => [...prev, { min_penalty: String(prev.length ? Math.max(...prev.map(x => Number(x.min_penalty) || 0)) + 1 : 0), start_time: '' }])} className="text-xs font-bold text-indigo-300 hover:text-indigo-200 flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> 구간 추가</button>
                </div>
                <div className="space-y-2">
                  {tiersDraft.length === 0 && <p className="text-xs text-neutral-600 border border-dashed border-neutral-800 rounded-lg p-3 text-center">구간을 추가해주세요. (페널티 0회 구간 필수)</p>}
                  {tiersDraft.map((t, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <span className="text-xs text-neutral-500 shrink-0">페널티</span>
                      <input type="number" min={0} value={t.min_penalty} onChange={e => setTiersDraft(prev => prev.map((x, j) => j === i ? { ...x, min_penalty: e.target.value } : x))} className="w-16 bg-neutral-950 border border-neutral-800 rounded-lg px-2 py-2 text-sm text-neutral-200 text-center focus:outline-none focus:border-indigo-400" />
                      <span className="text-xs text-neutral-500 shrink-0">회 이상 →</span>
                      <input type="datetime-local" value={t.start_time} onChange={e => setTiersDraft(prev => prev.map((x, j) => j === i ? { ...x, start_time: e.target.value } : x))} className="flex-1 min-w-0 bg-neutral-950 border border-neutral-800 rounded-lg px-2 py-2 text-sm text-neutral-200 focus:outline-none focus:border-indigo-400" />
                      <button onClick={() => setTiersDraft(prev => prev.filter((_, j) => j !== i))} className="p-1.5 text-neutral-500 hover:text-red-400 rounded transition" aria-label="구간 삭제"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between mt-5 pt-4 border-t border-neutral-800">
              <p className="text-[11px] text-neutral-500 flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" /> 현재 저장된 마감 시각: {settings.ticketing_end_time ? formatDateTimeClean(settings.ticketing_end_time) : '미설정'} · 구간 {settings.tiers.length}개</p>
              <button onClick={saveSettings} disabled={isSavingSettings} className="px-4 py-2.5 bg-indigo-500 hover:bg-indigo-400 disabled:opacity-50 text-white text-sm font-bold rounded-lg transition flex items-center gap-2"><Save className="w-4 h-4" /> {isSavingSettings ? '저장 중...' : '설정 저장'}</button>
            </div>
          </section>

          <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-3 md:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
              <h3 className="text-base font-bold text-neutral-200 flex items-center gap-2"><LayoutGrid className="w-5 h-5 text-indigo-400" /> 배치도 <span className="text-xs font-normal text-neutral-500">선점 {totalReserved} / {floorPlanSlots.filter(s => s.is_active).length}자리</span></h3>
              <div className="flex items-center gap-4 text-[11px] text-neutral-400">
                <span className="flex items-center gap-1.5"><span className="w-6 h-3 rounded-sm border-2 border-rose-500" /> 사진 (빈 자리)</span>
                <span className="flex items-center gap-1.5"><span className="w-6 h-3 rounded-sm border-2 border-blue-500" /> 영상 (빈 자리)</span>
                <span className="flex items-center gap-1.5"><span className="w-6 h-3 rounded-sm bg-rose-500" /> 선점됨</span>
                <span className="flex items-center gap-1.5"><span className="w-6 h-3 rounded-sm bg-neutral-700/40 border-2 border-dashed border-neutral-500" /> 사용 안 함</span>
              </div>
            </div>
            <p className="text-[11px] text-neutral-500 mb-5">자리를 클릭하면 사진/영상 종류 변경, 사용 여부, 학생 배정·취소를 할 수 있어요. 선점된 자리 옆에는 선점한 학생 이름이 표시되고, 층별로 이미지로 내려받을 수 있어요.</p>
            <div className="space-y-8">
              {FLOORS.map(f => (
                <div key={f.floor}>
                  <div className="flex items-center justify-between gap-3 mb-2">
                    <h4 className="text-sm font-bold text-neutral-200">{f.title}</h4>
                    <div className="flex items-center gap-1.5">
                      <button onClick={() => handleDownloadFloor(f.floor, f.title, 'dark')} disabled={downloadingFloor !== null} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-800 bg-neutral-950 text-xs font-bold text-neutral-300 hover:border-neutral-600 hover:text-white disabled:opacity-50 transition">
                        <Download className={`w-3.5 h-3.5 ${downloadingFloor === `${f.floor}-dark` ? 'animate-pulse' : ''}`} /> {downloadingFloor === `${f.floor}-dark` ? '만드는 중...' : `${f.title} 이미지`}
                      </button>
                      <button onClick={() => handleDownloadFloor(f.floor, f.title, 'light')} disabled={downloadingFloor !== null} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 bg-white text-xs font-bold text-neutral-800 hover:bg-neutral-100 disabled:opacity-50 transition">
                        <Download className={`w-3.5 h-3.5 ${downloadingFloor === `${f.floor}-light` ? 'animate-pulse' : ''}`} /> {downloadingFloor === `${f.floor}-light` ? '만드는 중...' : '화이트'}
                      </button>
                    </div>
                  </div>
                  <div className="bg-neutral-950 md:border md:border-neutral-800 md:rounded-xl p-0 md:p-4 -mx-3 md:mx-0 overflow-x-auto custom-scrollbar">
                    <ExhibitionFloorPlan floorDef={f} slots={floorPlanSlots.filter(s => s.floor === f.floor)} onSlotClick={setSlotModal} showNames svgRef={el => { floorSvgRefs.current[f.floor] = el; }} />
                  </div>
                  <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-1.5">
                    {floorPlanSlots.filter(s => s.floor === f.floor).map(s => {
                      const color = s.slot_type === 'video' ? PLAN_COLORS.video : PLAN_COLORS.photo;
                      const taken = s.reservations.length > 0;
                      return (
                        <button key={s.id} onClick={() => setSlotModal(s)} className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-left transition hover:border-neutral-600 ${s.is_active ? 'bg-neutral-950 border-neutral-800' : 'bg-neutral-900 border-dashed border-neutral-700 opacity-60'}`}>
                          <span className="shrink-0 w-7 h-4 rounded-sm border-2" style={{ borderColor: color, backgroundColor: taken ? color : 'transparent' }} />
                          <span className="text-xs font-bold text-neutral-300 w-8 shrink-0">{s.label}</span>
                          <span className={`text-xs truncate ${taken ? 'text-neutral-100 font-medium' : 'text-neutral-600'}`}>{taken ? s.reservations.map(r => r.name || r.student_id).join(', ') : s.is_active ? '비어 있음' : '사용 안 함'}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
