"use client";
import React, { useEffect, useState, useMemo, useRef } from 'react';
import Link from 'next/link';
import ResetPushNotificationButton from '@/components/ResetPushNotificationButton';
import { supabase } from '@/lib/supabase';
import { useAdminAuth, useLogout } from '@/lib/hooks';
import { getRoleBadge } from '@/lib/utils';
import NoticeModal from '@/components/NoticeModal';
import {
  Megaphone, Plus, Edit, Trash2, X, Eye, EyeOff,
  AlertTriangle, Search, ChevronLeft, ChevronRight,
  GraduationCap, Phone, Save, HelpCircle, Link2,
  Bold, Italic, Underline, Strikethrough, ChevronUp, ChevronDown
} from 'lucide-react';

export default function AdminNotices() {
  const { userInfo, isAuthLoading } = useAdminAuth();
  const handleLogout = useLogout();

  const [notices, setNotices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterUrgent, setFilterUrgent] = useState<'all' | 'urgent' | 'normal'>('all');
  const [filterHidden, setFilterHidden] = useState<'all' | 'public' | 'hidden'>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 10;

  const [contacts, setContacts] = useState<any[]>([]);
  const [editingContact, setEditingContact] = useState<any | null>(null);
  const [newContact, setNewContact] = useState({ role_name: '', name: '', phone_number: '' });
  const [isAddingContact, setIsAddingContact] = useState(false);

  const [noticeModal, setNoticeModal] = useState<{
    show: boolean;
    mode: 'create' | 'edit';
    data: { id: number | null; custom_id: string; title: string; content: string; is_urgent: boolean; is_hidden: boolean; author: string; created_at: string };
  }>({
    show: false,
    mode: 'create',
    data: { id: null, custom_id: '', title: '', content: '', is_urgent: false, is_hidden: false, author: '', created_at: '' },
  });

  const [confirmAlert, setConfirmAlert] = useState<{
    show: boolean; message: React.ReactNode; onConfirm: () => void; isDanger?: boolean;
  }>({ show: false, message: '', onConfirm: () => {} });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [idError, setIdError] = useState('');
  const [previewNotice, setPreviewNotice] = useState<any | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const isRecent = (date: string) => (new Date().getTime() - new Date(date).getTime()) < 7 * 24 * 60 * 60 * 1000;

  useEffect(() => {
    fetchNotices();
    fetchContacts();
    const channel = supabase.channel('rt_notices')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notices' }, fetchNotices)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  useEffect(() => {
    if (noticeModal.show || confirmAlert.show || !!previewNotice) document.body.style.overflow = 'hidden';
    else document.body.style.overflow = '';
    return () => { document.body.style.overflow = ''; };
  }, [noticeModal.show, confirmAlert.show, previewNotice]);

  const fetchNotices = async () => {
    setLoading(true);
    const { data } = await supabase.from('notices').select('*');
    const sorted = (data || []).sort((a: any, b: any) => {
      if (a.is_urgent !== b.is_urgent) return a.is_urgent ? -1 : 1;
      return b.id - a.id;
    });
    setNotices(sorted);
    setLoading(false);
  };

  const fetchContacts = async () => {
    const { data } = await supabase.from('department_contacts').select('*').order('id', { ascending: true });
    setContacts(data || []);
  };

  const toDateTimeLocal = (iso: string) => {
    if (!iso) return '';
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const filteredNotices = useMemo(() => {
    let result = notices;
    if (filterUrgent === 'urgent') result = result.filter(n => n.is_urgent);
    else if (filterUrgent === 'normal') result = result.filter(n => !n.is_urgent);
    if (filterHidden === 'public') result = result.filter(n => !n.is_hidden);
    else if (filterHidden === 'hidden') result = result.filter(n => n.is_hidden);
    const q = searchQuery.toLowerCase();
    if (q) result = result.filter(n => n.title?.toLowerCase().includes(q) || n.content?.toLowerCase().includes(q) || n.author?.toLowerCase().includes(q));
    return result;
  }, [notices, searchQuery, filterUrgent, filterHidden]);

  useEffect(() => { setCurrentPage(1); }, [searchQuery, filterUrgent, filterHidden]);

  const totalPages = Math.max(1, Math.ceil(filteredNotices.length / ITEMS_PER_PAGE));
  const paginatedNotices = useMemo(() =>
    filteredNotices.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE),
    [filteredNotices, currentPage]
  );

  // ── 서식 도구모음 ──
  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!e.ctrlKey && !e.metaKey) return;
    switch (e.key.toLowerCase()) {
      case 'b': e.preventDefault(); applyFormat('**', '**'); break;
      case 'i': e.preventDefault(); applyFormat('*', '*'); break;
      case 'u': e.preventDefault(); applyFormat('__', '__'); break;
      case 'k': e.preventDefault(); applyLink(); break;
    }
  };

  const applyFormat = (open: string, close: string, placeholder = '텍스트') => {
    const ta = textareaRef.current;
    if (!ta) return;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const selected = ta.value.slice(start, end) || placeholder;
    const newContent = ta.value.slice(0, start) + open + selected + close + ta.value.slice(end);
    updateModal('content', newContent);
    setTimeout(() => {
      ta.focus();
      ta.setSelectionRange(start + open.length, start + open.length + selected.length);
    }, 10);
  };

  const applyLink = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const selected = ta.value.slice(start, end) || '링크 텍스트';
    const newContent = ta.value.slice(0, start) + `[${selected}](https://)` + ta.value.slice(end);
    updateModal('content', newContent);
    setTimeout(() => {
      ta.focus();
      const urlStart = start + selected.length + 3;
      ta.setSelectionRange(urlStart, urlStart + 8);
    }, 10);
  };

  const openCreateModal = () => {
    setIdError('');
    setNoticeModal({
      show: true, mode: 'create',
      data: { id: null, custom_id: '', title: '', content: '', is_urgent: false, is_hidden: false, author: userInfo?.name || '', created_at: toDateTimeLocal(new Date().toISOString()) },
    });
  };

  const openEditModal = (notice: any) => {
    setIdError('');
    setNoticeModal({
      show: true, mode: 'edit',
      data: { id: notice.id, custom_id: String(notice.id), title: notice.title || '', content: notice.content || '', is_urgent: notice.is_urgent || false, is_hidden: notice.is_hidden || false, author: notice.author || '', created_at: toDateTimeLocal(notice.created_at || new Date().toISOString()) },
    });
  };

  const handleSaveNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noticeModal.data.title.trim()) return;
    setIdError('');

    const customId = noticeModal.data.custom_id.trim() ? parseInt(noticeModal.data.custom_id) : null;
    const isIdChanged = customId !== null && customId !== noticeModal.data.id;
    const needsDuplicateCheck = noticeModal.mode === 'create' ? customId !== null : isIdChanged;

    if (needsDuplicateCheck && customId !== null) {
      const { data: existing } = await supabase.from('notices').select('id').eq('id', customId).maybeSingle();
      if (existing) {
        setIdError(`게시글 번호 #${customId}은(는) 이미 사용 중입니다.`);
        return;
      }
    }

    setIsSubmitting(true);
    const payload: any = {
      title: noticeModal.data.title.trim(),
      content: noticeModal.data.content,
      is_urgent: noticeModal.data.is_urgent,
      is_hidden: noticeModal.data.is_hidden,
      author: noticeModal.data.author.trim() || '관리자',
      ...(noticeModal.data.created_at ? { created_at: new Date(noticeModal.data.created_at).toISOString() } : {}),
    };

    if (noticeModal.mode === 'edit' && noticeModal.data.id) {
      if (isIdChanged && customId !== null) payload.id = customId;
      await supabase.from('notices').update(payload).eq('id', noticeModal.data.id);
    } else {
      if (customId !== null) payload.id = customId;
      await supabase.from('notices').insert([payload]);
    }
    setIsSubmitting(false);
    setNoticeModal(prev => ({ ...prev, show: false }));
    fetchNotices();
  };

  const handleDeleteNotice = (notice: any) => {
    setConfirmAlert({
      show: true, isDanger: true,
      message: <><span className="text-indigo-300 font-bold">"{notice.title}"</span> 공지사항을 완전히 삭제하시겠습니까?<br />이 작업은 되돌릴 수 없습니다.</>,
      onConfirm: async () => {
        await supabase.from('notices').delete().eq('id', notice.id);
        setConfirmAlert(prev => ({ ...prev, show: false }));
        fetchNotices();
      },
    });
  };

  const handleToggleHidden = async (notice: any) => {
    await supabase.from('notices').update({ is_hidden: !notice.is_hidden }).eq('id', notice.id);
    fetchNotices();
  };

  // ── 연락처 저장 ──
  const handleSaveContact = async (contact: any) => {
    if (!contact.name.trim() && !contact.phone_number.trim()) return;
    if (contact.id) {
      await supabase.from('department_contacts').update({ role_name: contact.role_name, name: contact.name, phone_number: contact.phone_number }).eq('id', contact.id);
    } else {
      await supabase.from('department_contacts').insert([{ role_name: contact.role_name, name: contact.name, phone_number: contact.phone_number }]);
    }
    setEditingContact(null);
    setIsAddingContact(false);
    setNewContact({ role_name: '', name: '', phone_number: '' });
    fetchContacts();
  };

  const handleDeleteContact = (id: number) => {
    setConfirmAlert({
      show: true, isDanger: true,
      message: '이 연락처를 삭제하시겠습니까?',
      onConfirm: async () => {
        await supabase.from('department_contacts').delete().eq('id', id);
        setConfirmAlert(prev => ({ ...prev, show: false }));
        fetchContacts();
      },
    });
  };

  // ── 연락처 순서 변경 (데이터 스왑) ──
  const handleMoveContact = async (index: number, direction: 'up' | 'down') => {
    const swapIdx = direction === 'up' ? index - 1 : index + 1;
    if (swapIdx < 0 || swapIdx >= contacts.length) return;
    const a = contacts[index];
    const b = contacts[swapIdx];
    // Optimistic UI
    const updated = [...contacts];
    updated[index] = { ...a, role_name: b.role_name, name: b.name, phone_number: b.phone_number };
    updated[swapIdx] = { ...b, role_name: a.role_name, name: a.name, phone_number: a.phone_number };
    setContacts(updated);
    // Persist swap
    await Promise.all([
      supabase.from('department_contacts').update({ role_name: b.role_name, name: b.name, phone_number: b.phone_number }).eq('id', a.id),
      supabase.from('department_contacts').update({ role_name: a.role_name, name: a.name, phone_number: a.phone_number }).eq('id', b.id),
    ]);
  };

  const updateModal = (field: string, value: any) => {
    setNoticeModal(prev => ({ ...prev, data: { ...prev.data, [field]: value } }));
  };

  if (isAuthLoading) return null;

  return (
    <div className="p-4 md:p-8 font-sans selection:bg-indigo-400/30">

      {confirmAlert.show && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-6 md:p-8 w-full max-w-sm shadow-2xl flex flex-col items-center text-center">
            <div className={`w-12 h-12 rounded-full flex items-center justify-center mb-5 border shadow-inner ${confirmAlert.isDanger ? 'bg-red-500/20 border-red-500/50 text-red-500' : 'bg-indigo-400/20 border-indigo-400/50 text-indigo-400'}`}>
              <HelpCircle className="w-6 h-6" />
            </div>
            <div className="text-sm text-neutral-300 mb-8 leading-relaxed break-keep">{confirmAlert.message}</div>
            <div className="flex gap-3 w-full">
              <button onClick={() => setConfirmAlert(prev => ({ ...prev, show: false }))} className="flex-1 py-3 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-neutral-400 font-bold transition">취소</button>
              <button onClick={confirmAlert.onConfirm} className={`flex-1 py-3 rounded-lg font-bold transition shadow-lg text-white ${confirmAlert.isDanger ? 'bg-red-600 hover:bg-red-500 shadow-red-900/20' : 'bg-indigo-500 hover:bg-indigo-400 shadow-indigo-900/20'}`}>실행</button>
            </div>
          </div>
        </div>
      )}

      {previewNotice && (
        <NoticeModal
          notice={previewNotice}
          onClose={() => setPreviewNotice(null)}
          onBack={() => setPreviewNotice(null)}
          onLinkClick={(id) => {
            const linked = notices.find(n => n.id === id);
            if (linked) setPreviewNotice(linked);
          }}
          isRecent={isRecent}
          showAuthor
        />
      )}

      {noticeModal.show && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <form onSubmit={handleSaveNotice} className="bg-neutral-900 border border-neutral-700 rounded-xl w-full max-w-2xl shadow-2xl flex flex-col max-h-[90vh]" onClick={e => e.stopPropagation()}>
            <div className="bg-neutral-800 p-5 flex justify-between items-center border-b border-neutral-700 shrink-0 rounded-t-xl">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                {noticeModal.mode === 'create' ? <Plus className="text-indigo-400 w-5 h-5" /> : <Edit className="text-blue-400 w-5 h-5" />}
                공지사항 {noticeModal.mode === 'create' ? '작성' : '수정'}
              </h3>
              <button type="button" onClick={() => setNoticeModal(prev => ({ ...prev, show: false }))} aria-label="닫기" className="text-neutral-400 hover:text-white transition bg-neutral-950 p-1.5 rounded-full"><X size={16} /></button>
            </div>

            <div className="p-5 md:p-6 space-y-5 overflow-y-auto custom-scrollbar flex-1">
              <div className="flex flex-col sm:flex-row gap-3">
                <button type="button" onClick={() => updateModal('is_urgent', !noticeModal.data.is_urgent)}
                  className={`flex-1 py-2.5 rounded-lg border text-sm font-bold transition ${noticeModal.data.is_urgent ? 'bg-red-500/20 border-red-500/50 text-red-400' : 'bg-neutral-950 border-neutral-800 text-neutral-500 hover:border-neutral-700'}`}>
                  <AlertTriangle className="w-4 h-4 inline mr-1.5" />
                  {noticeModal.data.is_urgent ? '중요 공지 (ON)' : '중요 공지 (OFF)'}
                </button>
                <button type="button" onClick={() => updateModal('is_hidden', !noticeModal.data.is_hidden)}
                  className={`flex-1 py-2.5 rounded-lg border text-sm font-bold transition ${noticeModal.data.is_hidden ? 'bg-neutral-800 border-neutral-600 text-neutral-400' : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'}`}>
                  {noticeModal.data.is_hidden ? <><EyeOff className="w-4 h-4 inline mr-1.5" />숨김 (ON)</> : <><Eye className="w-4 h-4 inline mr-1.5" />공개 (ON)</>}
                </button>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <div className="sm:w-32 shrink-0 min-w-0">
                  <label className="block text-xs font-bold text-neutral-400 mb-1.5">게시글 번호</label>
                  <input
                    type="number"
                    min="1"
                    value={noticeModal.data.custom_id}
                    onChange={e => { updateModal('custom_id', e.target.value); setIdError(''); }}
                    placeholder="자동"
                    className={`w-full bg-neutral-950 border rounded-lg p-3 text-sm text-white focus:outline-none transition no-spinner ${idError ? 'border-red-500 focus:border-red-500' : 'border-neutral-700 focus:border-indigo-400'}`}
                  />
                  {idError && <p className="text-[10px] text-red-400 mt-1 break-keep">{idError}</p>}
                </div>
                <div className="flex-1 min-w-0">
                  <label className="block text-xs font-bold text-neutral-400 mb-1.5">제목 <span className="text-indigo-400">*</span></label>
                  <input required value={noticeModal.data.title} onChange={e => updateModal('title', e.target.value)} placeholder="공지 제목을 입력하세요" className="w-full bg-neutral-950 border border-neutral-700 rounded-lg p-3 text-sm text-white focus:outline-none focus:border-indigo-400 transition" />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <div className="flex-1 min-w-0">
                  <label className="block text-xs font-bold text-neutral-400 mb-1.5">작성자</label>
                  <input value={noticeModal.data.author} onChange={e => updateModal('author', e.target.value)} placeholder="관리자" className="w-full bg-neutral-950 border border-neutral-700 rounded-lg p-3 text-sm text-white focus:outline-none focus:border-indigo-400 transition" />
                </div>
                <div className="flex-1 min-w-0">
                  <label className="block text-xs font-bold text-neutral-400 mb-1.5">작성일</label>
                  <input type="datetime-local" value={noticeModal.data.created_at} onChange={e => updateModal('created_at', e.target.value)} className="w-full max-w-full min-w-0 bg-neutral-950 border border-neutral-700 rounded-lg p-3 text-sm text-white focus:outline-none focus:border-indigo-400 transition [color-scheme:dark]" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-400 mb-1.5">내용</label>
                {/* 서식 도구모음 */}
                <div className="flex flex-wrap items-center gap-1 bg-neutral-950 border border-neutral-700 rounded-t-lg px-2 py-1.5 border-b-0">
                  <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => applyFormat('**', '**')} title="굵게 (Ctrl+B)" className="w-7 h-7 flex items-center justify-center rounded hover:bg-neutral-800 text-neutral-300 hover:text-white transition font-bold text-sm"><Bold size={14} /></button>
                  <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => applyFormat('*', '*')} title="기울임 (Ctrl+I)" className="w-7 h-7 flex items-center justify-center rounded hover:bg-neutral-800 text-neutral-300 hover:text-white transition"><Italic size={14} /></button>
                  <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => applyFormat('__', '__')} title="밑줄 (Ctrl+U)" className="w-7 h-7 flex items-center justify-center rounded hover:bg-neutral-800 text-neutral-300 hover:text-white transition"><Underline size={14} /></button>
                  <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => applyFormat('~~', '~~')} title="취소선" className="w-7 h-7 flex items-center justify-center rounded hover:bg-neutral-800 text-neutral-300 hover:text-white transition"><Strikethrough size={14} /></button>
                  <div className="w-px h-4 bg-neutral-700 mx-0.5" />
                  <button type="button" onMouseDown={e => e.preventDefault()} onClick={applyLink} title="링크 삽입 (Ctrl+K)" className="w-7 h-7 flex items-center justify-center rounded hover:bg-neutral-800 text-neutral-300 hover:text-white transition"><Link2 size={14} /></button>
                  <div className="w-px h-4 bg-neutral-700 mx-0.5" />
                  <span className="text-[10px] text-neutral-600 ml-1">이미지: <code className="bg-neutral-800 px-1 rounded text-neutral-500">{'{'+'URL}'}</code></span>
                  <span className="text-[10px] text-neutral-600 ml-2">공지 링크: <code className="bg-neutral-800 px-1 rounded text-neutral-500">[게시글:ID]</code></span>
                </div>
                <textarea
                  ref={textareaRef}
                  value={noticeModal.data.content}
                  onChange={e => updateModal('content', e.target.value)}
                  onKeyDown={handleEditorKeyDown}
                  placeholder={"내용을 입력하세요.\n텍스트를 드래그 선택 후 도구모음 버튼으로 서식을 적용할 수 있습니다."}
                  rows={12}
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-b-lg p-3 text-sm text-white focus:outline-none focus:border-indigo-400 transition resize-none custom-scrollbar leading-relaxed"
                />
              </div>
            </div>

            <div className="p-4 bg-neutral-950 border-t border-neutral-800 flex justify-end gap-3 rounded-b-xl shrink-0">
              <button type="button" onClick={() => setNoticeModal(prev => ({ ...prev, show: false }))} className="px-5 py-2.5 text-sm font-bold text-neutral-400 hover:text-white transition">취소</button>
              <button type="submit" disabled={isSubmitting} className={`px-6 py-2.5 text-sm font-bold rounded-md transition shadow-lg disabled:opacity-50 flex items-center gap-2 active:scale-[0.97] ${noticeModal.mode === 'create' ? 'bg-emerald-600 text-white hover:bg-emerald-500 shadow-emerald-600/20' : 'bg-indigo-400 text-neutral-950 hover:bg-indigo-300 shadow-indigo-400/20'}`}>
                <Save size={16} /> {isSubmitting ? '저장 중...' : (noticeModal.mode === 'create' ? '게시하기' : '수정 저장')}
              </button>
            </div>
          </form>
        </div>
      )}

      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-neutral-800 gap-4">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-neutral-100 flex items-center gap-2">
            <Megaphone className="w-6 h-6 text-indigo-400" /> 공지사항 관리
          </h2>
          <p className="text-xs md:text-sm text-neutral-400 mt-1">공지사항을 작성·수정·삭제하고 학과 연락처를 관리합니다.</p>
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

      <div className="flex flex-col xl:flex-row gap-6 items-start">

        {/* ── 공지사항 목록 ── */}
        <div className="flex-1 min-w-0">
          <div className="flex flex-col gap-3 mb-5">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
                <input type="text" placeholder="제목, 내용, 작성자 검색..." aria-label="제목, 내용, 작성자 검색" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="w-full bg-neutral-900 border border-neutral-700 rounded-md pl-9 pr-4 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-400 transition" />
              </div>
              <button onClick={openCreateModal} className="flex items-center justify-center gap-2 px-5 py-2.5 bg-emerald-600 text-white font-bold rounded-md hover:bg-emerald-500 transition shrink-0 shadow-lg shadow-emerald-600/10 active:scale-[0.97]">
                <Plus size={16} /> 공지 작성
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {(['all', 'urgent', 'normal'] as const).map(v => (
                <button key={v} onClick={() => setFilterUrgent(v)}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold border transition ${filterUrgent === v ? 'bg-indigo-400/20 border-indigo-400/50 text-indigo-300' : 'bg-neutral-900 border-neutral-700 text-neutral-400 hover:border-neutral-600'}`}>
                  분류: {v === 'all' ? '전체' : v === 'urgent' ? '중요' : '일반'}
                </button>
              ))}
              <div className="w-px bg-neutral-700 mx-1" />
              {(['all', 'public', 'hidden'] as const).map(v => (
                <button key={v} onClick={() => setFilterHidden(v)}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold border transition ${filterHidden === v ? 'bg-indigo-400/20 border-indigo-400/50 text-indigo-300' : 'bg-neutral-900 border-neutral-700 text-neutral-400 hover:border-neutral-600'}`}>
                  공개: {v === 'all' ? '전체' : v === 'public' ? '공개' : '숨김'}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-neutral-900 border border-neutral-800 rounded-lg overflow-hidden shadow-xl">
            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-left text-sm whitespace-nowrap table-fixed min-w-[580px]">
                <thead className="bg-neutral-800 text-neutral-400 border-b border-neutral-700 text-xs">
                  <tr>
                    <th className="p-4 pl-5 w-[45%] font-bold">제목</th>
                    <th className="p-4 w-[12%] text-center font-bold">분류</th>
                    <th className="p-4 w-[12%] text-center font-bold">공개</th>
                    <th className="p-4 w-[16%] font-bold">작성일</th>
                    <th className="p-4 w-[15%] text-center font-bold">관리</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800/50">
                  {loading ? (
                    <tr><td colSpan={5} className="p-12 text-center text-neutral-500">불러오는 중...</td></tr>
                  ) : paginatedNotices.length === 0 ? (
                    <tr><td colSpan={5} className="p-12 text-center text-neutral-500">공지사항이 없습니다.</td></tr>
                  ) : (
                    paginatedNotices.map((notice, idx) => (
                      <tr key={notice.id} className={`hover:bg-neutral-800/40 transition ${idx % 2 === 1 ? 'bg-neutral-950/40' : ''} ${notice.is_hidden ? 'opacity-50' : ''}`}>
                        <td className="p-4 pl-5">
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-mono font-bold text-neutral-400 bg-neutral-800 border border-neutral-700 px-1.5 py-0.5 rounded shrink-0">#{notice.id}</span>
                            <button
                              onClick={() => setPreviewNotice(notice)}
                              className="font-medium text-neutral-200 hover:text-indigo-300 truncate transition text-left"
                              title={notice.title}
                            >{notice.title}</button>
                          </div>
                          {notice.author && <span className="text-xs text-neutral-500 mt-0.5 block">{notice.author}</span>}
                        </td>
                        <td className="p-4 text-center">
                          {notice.is_urgent
                            ? <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-red-500/20 text-red-400 border border-red-500/20">중요</span>
                            : <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-neutral-800 text-neutral-400 border border-neutral-700">일반</span>}
                        </td>
                        <td className="p-4 text-center">
                          <button onClick={() => handleToggleHidden(notice)} title={notice.is_hidden ? '클릭하여 공개' : '클릭하여 숨김'} className="inline-flex items-center gap-1 px-2 py-1 rounded-md transition hover:opacity-80 text-[10px] font-bold">
                            {notice.is_hidden
                              ? <><EyeOff size={11} className="text-neutral-500" /><span className="text-neutral-500 border border-neutral-700 bg-neutral-900 px-1.5 py-0.5 rounded">숨김</span></>
                              : <><Eye size={11} className="text-emerald-400" /><span className="text-emerald-400 border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 rounded">공개</span></>}
                          </button>
                        </td>
                        <td className="p-4 text-xs text-neutral-500">
                          {new Date(notice.created_at).toLocaleDateString('ko-KR', { year: '2-digit', month: '2-digit', day: '2-digit' })}
                        </td>
                        <td className="p-4 text-center">
                          <div className="flex items-center justify-center gap-2">
                            <button onClick={() => openEditModal(notice)} className="p-1.5 bg-neutral-950 text-neutral-400 hover:text-blue-400 hover:bg-blue-500/10 border border-neutral-700 hover:border-blue-500/30 rounded-md transition" title="수정" aria-label="수정"><Edit size={14} /></button>
                            <button onClick={() => handleDeleteNotice(notice)} className="p-1.5 bg-neutral-950 text-neutral-400 hover:text-red-400 hover:bg-red-500/10 border border-neutral-700 hover:border-red-500/30 rounded-md transition" title="삭제" aria-label="삭제"><Trash2 size={14} /></button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex justify-between items-center p-4 bg-neutral-800/50 border-t border-neutral-700">
              <span className="text-xs text-neutral-500">총 {filteredNotices.length}개</span>
              <div className="flex items-center gap-4">
                <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} aria-label="이전 페이지" className="p-1.5 rounded bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 transition"><ChevronLeft size={16} /></button>
                <span className="text-sm font-bold text-neutral-200">{currentPage} <span className="text-neutral-600 font-normal">/ {totalPages}</span></span>
                <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} aria-label="다음 페이지" className="p-1.5 rounded bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 transition"><ChevronRight size={16} /></button>
              </div>
            </div>
          </div>
        </div>

        {/* ── 학과 연락처 관리 패널 ── */}
        <div className="xl:w-80 shrink-0 bg-neutral-900 border border-neutral-800 rounded-xl shadow-xl overflow-hidden">
          <div className="bg-neutral-800 px-5 py-4 border-b border-neutral-700 flex items-center justify-between">
            <h3 className="text-sm font-bold text-neutral-100 flex items-center gap-2">
              <Phone className="w-4 h-4 text-indigo-400" /> 학과 연락처 관리
            </h3>
            <button
              onClick={() => { setIsAddingContact(true); setEditingContact(null); }}
              className="flex items-center gap-1 px-2.5 py-1.5 bg-indigo-400/10 text-indigo-300 border border-indigo-400/20 rounded-md hover:bg-indigo-400/20 transition text-xs font-bold"
            >
              <Plus size={13} /> 추가
            </button>
          </div>

          <div className="p-4 space-y-2 max-h-[520px] overflow-y-auto custom-scrollbar">
            {isAddingContact && (
              <div className="bg-neutral-950 border border-indigo-400/30 rounded-lg p-3 space-y-2 mb-3">
                <p className="text-[10px] font-bold text-indigo-300 mb-2">새 연락처 추가</p>
                <input value={newContact.role_name} onChange={e => setNewContact({ ...newContact, role_name: e.target.value })} placeholder="직책 (예: 교수)" className="w-full bg-neutral-900 border border-neutral-800 rounded-md px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-400 transition" />
                <input value={newContact.name} onChange={e => setNewContact({ ...newContact, name: e.target.value })} placeholder="이름 *" className="w-full bg-neutral-900 border border-neutral-800 rounded-md px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-400 transition" />
                <input value={newContact.phone_number} onChange={e => setNewContact({ ...newContact, phone_number: e.target.value })} placeholder="전화번호" className="w-full bg-neutral-900 border border-neutral-800 rounded-md px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-400 transition" />
                <div className="flex gap-2 pt-1">
                  <button onClick={() => { setIsAddingContact(false); setNewContact({ role_name: '', name: '', phone_number: '' }); }} className="flex-1 py-1.5 text-xs font-bold text-neutral-400 hover:text-white bg-neutral-900 border border-neutral-800 rounded-md transition">취소</button>
                  <button onClick={() => handleSaveContact(newContact)} className="flex-1 py-1.5 text-xs font-bold text-neutral-950 bg-indigo-400 hover:bg-indigo-300 rounded-md transition flex items-center justify-center gap-1"><Save size={12} /> 저장</button>
                </div>
              </div>
            )}

            {contacts.length === 0 && !isAddingContact ? (
              <div className="py-8 text-center text-neutral-500 text-xs border border-dashed border-neutral-800 rounded-lg">등록된 연락처가 없습니다.</div>
            ) : (
              contacts.map((contact, index) => (
                <div key={contact.id} className="bg-neutral-950 border border-neutral-800 rounded-lg p-3">
                  {editingContact?.id === contact.id ? (
                    <div className="space-y-2">
                      <input value={editingContact.role_name} onChange={e => setEditingContact({ ...editingContact, role_name: e.target.value })} placeholder="직책" className="w-full bg-neutral-900 border border-neutral-800 rounded-md px-3 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-400 transition" />
                      <input value={editingContact.name} onChange={e => setEditingContact({ ...editingContact, name: e.target.value })} placeholder="이름 *" className="w-full bg-neutral-900 border border-neutral-800 rounded-md px-3 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-400 transition" />
                      <input value={editingContact.phone_number} onChange={e => setEditingContact({ ...editingContact, phone_number: e.target.value })} placeholder="전화번호" className="w-full bg-neutral-900 border border-neutral-800 rounded-md px-3 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-400 transition" />
                      <div className="flex gap-2 pt-1">
                        <button onClick={() => setEditingContact(null)} className="flex-1 py-1.5 text-xs font-bold text-neutral-400 hover:text-white bg-neutral-900 border border-neutral-800 rounded-md transition">취소</button>
                        <button onClick={() => handleSaveContact(editingContact)} className="flex-1 py-1.5 text-xs font-bold text-neutral-950 bg-indigo-400 hover:bg-indigo-300 rounded-md transition flex items-center justify-center gap-1"><Save size={12} /> 저장</button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      {/* 순서 변경 버튼 */}
                      <div className="flex flex-col gap-0.5 shrink-0">
                        <button onClick={() => handleMoveContact(index, 'up')} disabled={index === 0} className="p-0.5 text-neutral-600 hover:text-neutral-300 disabled:opacity-20 disabled:cursor-not-allowed transition rounded hover:bg-neutral-800">
                          <ChevronUp size={13} />
                        </button>
                        <button onClick={() => handleMoveContact(index, 'down')} disabled={index === contacts.length - 1} className="p-0.5 text-neutral-600 hover:text-neutral-300 disabled:opacity-20 disabled:cursor-not-allowed transition rounded hover:bg-neutral-800">
                          <ChevronDown size={13} />
                        </button>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {contact.role_name && <span className="text-[10px] font-bold text-neutral-500">{contact.role_name}</span>}
                          <span className="text-xs font-semibold text-neutral-200">{contact.name}</span>
                        </div>
                        {contact.phone_number && <span className="text-[11px] text-blue-400 font-mono">{contact.phone_number}</span>}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button onClick={() => { setEditingContact({ ...contact }); setIsAddingContact(false); }} aria-label="연락처 수정" className="p-1.5 text-neutral-400 hover:text-blue-400 hover:bg-blue-500/10 border border-transparent hover:border-blue-500/20 rounded-md transition"><Edit size={13} /></button>
                        <button onClick={() => handleDeleteContact(contact.id)} aria-label="연락처 삭제" className="p-1.5 text-neutral-400 hover:text-red-400 hover:bg-red-500/10 border border-transparent hover:border-red-500/20 rounded-md transition"><Trash2 size={13} /></button>
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
