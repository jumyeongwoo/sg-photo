"use client";
import React, { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useStudentAuth, useLogout } from '@/lib/hooks';
import CustomAlert from '@/components/CustomAlert';
import StudentSidebar from '@/components/StudentSidebar';
import StudentPageHeader from '@/components/StudentPageHeader';
import NoticeModal from '@/components/NoticeModal';
import { Megaphone } from 'lucide-react';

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
        if(data) setNotices([...data].sort((a, b) => {
        if (a.is_urgent !== b.is_urgent) return a.is_urgent ? -1 : 1;
        return b.id - a.id;
      }));
        setLoading(false);
      });
    }
  }, [session]);

  const handleLogout = useLogout();

  const handleOpenNotice = (notice: any) => { setSelectedNotice(notice); setNoticeHistory([notice]); };
  
  const handleNoticeLinkClick = async (id: number) => {
    let notice = notices.find(n => n.id === id) || (await supabase.from('notices').select('*').eq('id', id).single()).data;
    if (notice) { setSelectedNotice(notice); setNoticeHistory(prev => [...prev, notice]); }
  };

  const handleBackNotice = () => {
    if (noticeHistory.length > 1) { const newHist = noticeHistory.slice(0, -1); setNoticeHistory(newHist); setSelectedNotice(newHist[newHist.length - 1]); }
    else { setSelectedNotice(null); setNoticeHistory([]); }
  };

  const urgentNotices = notices.filter(n => n.is_urgent);
  const normalNotices = notices.filter(n => !n.is_urgent);
  const totalPages = Math.max(1, Math.ceil(normalNotices.length / itemsPerPage));
  const paginatedNormalNotices = normalNotices.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  if (isAuthLoading || !session) return <div className="min-h-dvh bg-neutral-950"></div>;

  return (
    <div className="min-h-dvh bg-neutral-950 text-neutral-200 flex flex-col md:flex-row font-sans">
      <CustomAlert alertData={customAlert} setAlertData={setCustomAlert} />
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[200] focus:px-4 focus:py-2 focus:rounded-md focus:bg-amber-600 focus:text-white focus:font-bold">본문으로 바로가기</a>
      <StudentSidebar userInfo={userInfo} />

      {selectedNotice && (
        <NoticeModal
          notice={selectedNotice}
          onClose={() => { setSelectedNotice(null); setNoticeHistory([]); }}
          onBack={handleBackNotice}
          onLinkClick={handleNoticeLinkClick}
          isRecent={isRecent}
          showAuthor
        />
      )}

      <main id="main-content" className="flex-1 p-4 md:p-8 overflow-y-auto custom-scrollbar selection:bg-neutral-800">
        <StudentPageHeader
          title={<><Megaphone className="w-6 h-6 text-neutral-400" />공지사항</>}
          subtitle="학과의 주요 일정 및 안내 사항을 확인하세요."
          userInfo={userInfo}
          onLogout={handleLogout}
        />

        <div className="w-full max-w-5xl">
          {loading ? <div className="py-20 text-center text-neutral-500">공지사항을 불러오는 중입니다...</div> : notices.length === 0 ? <div className="bg-neutral-900 p-12 text-center text-neutral-500 rounded-xl">등록된 공지사항이 없습니다.</div> : (
            <>
              <div className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden shadow-xl divide-y divide-neutral-800">
                <div className="hidden sm:grid grid-cols-5 p-4 bg-neutral-800 text-xs font-semibold text-neutral-400">
                  <div className="col-span-3 text-center">제목</div><div className="text-center">작성자</div><div className="text-center">작성일시</div>
                </div>
                
                {urgentNotices.map((notice) => (
                  <button key={notice.id} onClick={() => handleOpenNotice(notice)} className="w-full text-left grid grid-cols-1 sm:grid-cols-5 p-4 items-center bg-red-500/5 hover:bg-red-500/10">
                    <div className="col-span-3 flex items-center gap-3"><span className="px-2 py-0.5 text-[10px] font-bold rounded bg-red-500/20 text-red-400 shrink-0">중요</span><span className="text-sm font-semibold text-neutral-100 truncate">{notice.title}</span></div>
                    <div className="hidden sm:block text-center text-xs text-neutral-400">{notice.author || '관리자'}</div><div className="hidden sm:block text-center text-xs text-neutral-400">{new Date(notice.created_at).toLocaleDateString('ko-KR')}</div>
                  </button>
                ))}

                {paginatedNormalNotices.map((notice) => (
                  <button key={notice.id} onClick={() => handleOpenNotice(notice)} className="w-full text-left grid grid-cols-1 sm:grid-cols-5 p-4 items-center hover:bg-neutral-800/50">
                    <div className="col-span-3 flex items-center gap-3"><span className="px-2 py-0.5 text-[10px] font-bold rounded bg-neutral-800 text-neutral-400 shrink-0">일반</span><span className="text-sm font-semibold text-neutral-300 truncate">{notice.title}</span></div>
                    <div className="hidden sm:block text-center text-xs text-neutral-400">{notice.author || '관리자'}</div><div className="hidden sm:block text-center text-xs text-neutral-400">{new Date(notice.created_at).toLocaleDateString('ko-KR')}</div>
                  </button>
                ))}
              </div>

              {totalPages > 1 && (
                <div className="flex justify-center items-center gap-2 mt-6">
                  <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} className="px-3 py-1.5 rounded-md bg-neutral-900 border border-neutral-800 text-sm disabled:opacity-50">이전</button>
                  <span className="text-neutral-400 text-sm font-bold">{currentPage} / {totalPages}</span>
                  <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} className="px-3 py-1.5 rounded-md bg-neutral-900 border border-neutral-800 text-sm disabled:opacity-50">다음</button>
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}