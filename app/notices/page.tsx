"use client";
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { getRoleBadge } from '@/lib/utils';
import { useStudentAuth } from '@/lib/hooks';
import CustomAlert from '@/components/CustomAlert';
import StudentSidebar from '@/components/StudentSidebar';
import { Settings } from 'lucide-react';

const LinkedNoticeCard = ({ id, onLinkClick, isRecent }: { id: number, onLinkClick: (id: number) => void, isRecent: (date: string) => boolean }) => {
  const [notice, setNotice] = useState<any>(null);
  useEffect(() => { supabase.from('notices').select('*').eq('id', id).single().then(({data}) => setNotice(data)); }, [id]);
  if (!notice) return null;
  return (
    <button onClick={() => onLinkClick(id)} className="w-full text-left p-3.5 my-2 border bg-[#131314] hover:bg-[#282A2C] border-[#333538] rounded-xl flex items-start gap-3 transition">
      <span className={`px-2 py-0.5 text-[10px] font-bold rounded mt-0.5 shrink-0 ${notice.is_urgent ? 'bg-red-500/20 text-red-400' : 'bg-zinc-800 text-gray-400'}`}>{notice.is_urgent ? '중요' : '일반'}</span>
      <div>
        <div className="flex items-center gap-2"><span className="text-sm font-medium text-gray-200">{notice.title}</span></div>
        <p className="text-[11px] text-gray-400 mt-1 line-clamp-1">{(notice.content || '').replace(/\{([^}]+)\}/g, '').replace(/\[게시글:\d+\]/g, '[연관 공지]').trim().split('\n')[0]}</p>
      </div>
    </button>
  );
};

export default function NoticeList() {
  const [customAlert, setCustomAlert] = useState<any>({ show: false, message: '' });
  const { session, userInfo, isAuthLoading } = useStudentAuth(setCustomAlert);
  
  const [notices, setNotices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedNotice, setSelectedNotice] = useState<any>(null);
  const [noticeHistory, setNoticeHistory] = useState<any[]>([]);
  
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;
  
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000); 
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (selectedNotice || customAlert.show) document.body.style.overflow = 'hidden';
    else document.body.style.overflow = '';
    return () => { document.body.style.overflow = ''; };
  }, [selectedNotice, customAlert.show]);

  const isRecent = (dateString: string) => (now.getTime() - new Date(dateString).getTime()) <= 3 * 24 * 60 * 60 * 1000;

  useEffect(() => {
    if(session) {
      setLoading(true);
      supabase.from('notices').select('*').eq('is_hidden', false).order('created_at', { ascending: false }).then(({data}) => {
        if(data) setNotices([...data].sort((a, b) => (a.is_urgent === b.is_urgent ? 0 : a.is_urgent ? -1 : 1)));
        setLoading(false);
      });
    }
  }, [session]);

  const handleLogout = async () => { await supabase.auth.signOut(); window.location.href = '/'; };

  const handleOpenNotice = (notice: any) => { setSelectedNotice(notice); setNoticeHistory([notice]); };
  
  const handleNoticeLinkClick = async (id: number) => {
    let notice = notices.find(n => n.id === id) || (await supabase.from('notices').select('*').eq('id', id).single()).data;
    if (notice) { setSelectedNotice(notice); setNoticeHistory(prev => [...prev, notice]); }
  };

  const handleBackNotice = () => {
    if (noticeHistory.length > 1) { const newHist = noticeHistory.slice(0, -1); setNoticeHistory(newHist); setSelectedNotice(newHist[newHist.length - 1]); }
    else { setSelectedNotice(null); setNoticeHistory([]); }
  };

  const renderParsedContent = (content: string) => {
    return content?.split(/(\{[^}]+\}|\[게시글:\d+\])/g).map((part, index) => {
      if (part.startsWith('{') && part.endsWith('}')) return <img key={index} src={part.slice(1, -1)} alt="이미지" className="my-3 rounded-xl border border-[#333538] max-w-full mx-auto" />;
      if (part.startsWith('[게시글:') && part.endsWith(']')) return <LinkedNoticeCard key={index} id={parseInt(part.replace(/[^0-9]/g, ''), 10)} onLinkClick={handleNoticeLinkClick} isRecent={isRecent} />;
      return <span key={index}>{part}</span>;
    });
  };

  const urgentNotices = notices.filter(n => n.is_urgent);
  const normalNotices = notices.filter(n => !n.is_urgent);
  const totalPages = Math.max(1, Math.ceil(normalNotices.length / itemsPerPage));
  const paginatedNormalNotices = normalNotices.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  if (isAuthLoading || !session) return <div className="min-h-screen bg-[#131314]"></div>;

  return (
    <div className="min-h-screen bg-[#131314] text-gray-200 flex flex-col md:flex-row font-sans">
      <CustomAlert alertData={customAlert} setAlertData={setCustomAlert} />
      <StudentSidebar userInfo={userInfo} />

      {selectedNotice && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => {setSelectedNotice(null); setNoticeHistory([]);}}>
          <div className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-6 md:p-8 w-full max-w-2xl shadow-2xl relative max-h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}>
            <button onClick={() => {setSelectedNotice(null); setNoticeHistory([]);}} className="absolute top-4 right-4 text-gray-400 hover:text-white transition">✕</button>
            <h2 className="text-xl font-bold mb-2 break-keep flex items-center gap-3">
              {selectedNotice.is_urgent ? <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-red-500/20 text-red-400">중요</span> : <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-zinc-800 text-gray-400">일반</span>}
              {selectedNotice.title}
            </h2>
            <div className="text-xs text-gray-500 pb-4 mb-4 border-b border-[#333538]">{new Date(selectedNotice.created_at).toLocaleString('ko-KR')} • {selectedNotice.author || '관리자'}</div>
            <div className="text-gray-300 text-sm whitespace-pre-wrap overflow-y-auto flex-1 pr-2 custom-scrollbar">
              {renderParsedContent(selectedNotice.content)}
            </div>
            <button onClick={handleBackNotice} className="mt-6 w-full py-3 bg-[#282A2C] rounded-xl text-sm">닫기</button>
          </div>
        </div>
      )}

      <main className="flex-1 p-4 md:p-8 overflow-y-auto selection:bg-[#333538]">
        <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-[#333538] gap-4">
          <div><h2 className="text-xl md:text-2xl font-bold text-gray-100">공지사항</h2><p className="text-xs md:text-sm text-gray-400 mt-1">학과의 주요 일정 및 안내 사항을 확인하세요.</p></div>
          <div className="flex items-center space-x-3 w-full lg:w-auto justify-end">
            {(userInfo?.role === '조교' || userInfo?.role === '근로' || userInfo?.role === '근로학생') && (
              <Link href="/admin" className="px-3 py-2 text-xs font-bold text-yellow-400 bg-yellow-500/10 border border-yellow-500/20 rounded-xl flex items-center gap-1.5">
                <Settings className="w-3.5 h-3.5" /> 관리자
              </Link>
            )}
            <div className="bg-[#1E1F22] border border-[#333538] px-3 py-2 rounded-xl flex items-center space-x-3 truncate">
              <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getRoleBadge(userInfo?.role || '학생')}`}>{userInfo?.role || '학생'}</span>
              <span className="text-xs md:text-sm font-medium text-gray-300 truncate">
                {userInfo ? <>{userInfo.prefix}<span className="font-bold text-gray-100">{userInfo.name}</span>{userInfo.studentId}</> : '사용자'}
              </span>
            </div>
            <button onClick={handleLogout} className="px-3 py-2 text-xs font-medium text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl">로그아웃</button>
          </div>
        </header>

        <div className="w-full max-w-5xl">
          {loading ? <div className="py-20 text-center text-gray-500">공지사항을 불러오는 중입니다...</div> : notices.length === 0 ? <div className="bg-[#1E1F22] p-12 text-center text-gray-500 rounded-2xl">등록된 공지사항이 없습니다.</div> : (
            <>
              <div className="bg-[#1E1F22] border border-[#333538] rounded-2xl overflow-hidden shadow-xl divide-y divide-[#333538]">
                <div className="hidden sm:grid grid-cols-5 p-4 bg-[#282A2C] text-xs font-semibold text-gray-400">
                  <div className="col-span-3 text-center">제목</div><div className="text-center">작성자</div><div className="text-center">작성일시</div>
                </div>
                
                {urgentNotices.map((notice) => (
                  <button key={notice.id} onClick={() => handleOpenNotice(notice)} className="w-full text-left grid grid-cols-1 sm:grid-cols-5 p-4 items-center bg-red-500/5 hover:bg-red-500/10">
                    <div className="col-span-3 flex items-center gap-3"><span className="px-2 py-0.5 text-[10px] font-bold rounded bg-red-500/20 text-red-400 shrink-0">중요</span><span className="text-sm font-semibold text-gray-100 truncate">{notice.title}</span></div>
                    <div className="hidden sm:block text-center text-xs text-gray-400">{notice.author || '관리자'}</div><div className="hidden sm:block text-center text-xs text-gray-400">{new Date(notice.created_at).toLocaleDateString('ko-KR')}</div>
                  </button>
                ))}

                {paginatedNormalNotices.map((notice) => (
                  <button key={notice.id} onClick={() => handleOpenNotice(notice)} className="w-full text-left grid grid-cols-1 sm:grid-cols-5 p-4 items-center hover:bg-[#282A2C]/50">
                    <div className="col-span-3 flex items-center gap-3"><span className="px-2 py-0.5 text-[10px] font-bold rounded bg-zinc-800 text-gray-400 shrink-0">일반</span><span className="text-sm font-semibold text-gray-300 truncate">{notice.title}</span></div>
                    <div className="hidden sm:block text-center text-xs text-gray-400">{notice.author || '관리자'}</div><div className="hidden sm:block text-center text-xs text-gray-400">{new Date(notice.created_at).toLocaleDateString('ko-KR')}</div>
                  </button>
                ))}
              </div>

              {totalPages > 1 && (
                <div className="flex justify-center items-center gap-2 mt-6">
                  <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} className="px-3 py-1.5 rounded-lg bg-[#1E1F22] border border-[#333538] text-sm disabled:opacity-50">이전</button>
                  <span className="text-gray-400 text-sm font-bold">{currentPage} / {totalPages}</span>
                  <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} className="px-3 py-1.5 rounded-lg bg-[#1E1F22] border border-[#333538] text-sm disabled:opacity-50">다음</button>
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}