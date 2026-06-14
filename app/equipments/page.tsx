"use client";
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { getRoleBadge } from '@/lib/utils';
import { useStudentAuth } from '@/lib/hooks';
import CustomAlert from '@/components/CustomAlert';
import StudentSidebar from '@/components/StudentSidebar';
import { Settings, Search, Image as ImageIcon, Package } from 'lucide-react';

const STATUS_STYLES: Record<string, string> = {
  '외부 반출 대여 가능': 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  '추가 기자재 대여 가능': 'bg-green-500/10 text-green-400 border-green-500/20',
  '제한적 대여 가능': 'bg-amber-500/10 text-amber-400 border-amber-500/20',
  '대여 불가능': 'bg-red-500/10 text-red-400 border-red-500/20',
};

const getStatusStyle = (s: string) => {
  if (STATUS_STYLES[s]) return STATUS_STYLES[s];
  if (s.includes('불가')) return 'bg-red-500/10 text-red-400 border-red-500/20';
  if (s.includes('제한')) return 'bg-amber-500/10 text-amber-400 border-amber-500/20';
  if (s.includes('외부')) return 'bg-blue-500/10 text-blue-400 border-blue-500/20';
  if (s.includes('가능')) return 'bg-green-500/10 text-green-400 border-green-500/20';
  return 'bg-zinc-800 text-gray-400 border-zinc-700';
};

const parseStatuses = (status: string | null): string[] =>
  status ? status.split(',').map(s => s.trim()).filter(Boolean) : [];

const StatusBadges = ({ status }: { status: string | null }) => {
  const statuses = parseStatuses(status);
  if (statuses.length === 0) return <span className="text-xs text-gray-500">—</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {statuses.map(s => (
        <span key={s} className={`px-2 py-0.5 text-[11px] font-bold rounded-full border ${getStatusStyle(s)}`}>{s}</span>
      ))}
    </div>
  );
};

export default function EquipmentList() {
  const [customAlert, setCustomAlert] = useState<any>({ show: false, message: '' });
  const { session, userInfo, isAuthLoading } = useStudentAuth(setCustomAlert);

  const [equipmentList, setEquipmentList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState('전체');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 12;

  useEffect(() => {
    const fetchEquipment = async () => {
      setLoading(true);
      const { data } = await supabase.from('equipments').select('id, name, category, status, total_count, image_url').order('id', { ascending: true });
      setEquipmentList(data || []);
      setLoading(false);
    };
    if (session) fetchEquipment();
  }, [session]);

  const handleLogout = async () => { await supabase.auth.signOut(); window.location.href = '/'; };

  const getCategoryStats = () => {
    const stats: Record<string, number> = {};
    let totalCount = 0;
    equipmentList.forEach(item => { const cat = item.category || '기타'; stats[cat] = (stats[cat] || 0) + 1; totalCount++; });
    const sortedCategories = Object.entries(stats).sort((a, b) => b[1] - a[1]).map(([cat, count]) => ({ name: cat, count, label: `${cat} (${count})` }));
    return [{ name: '전체', count: totalCount, label: `전체 (${totalCount})` }, ...sortedCategories];
  };

  useEffect(() => { setCurrentPage(1); }, [searchQuery, activeCategory]);

  const filteredEquipment = equipmentList.filter(item => {
    const matchesCategory = activeCategory === '전체' || item.category === activeCategory;
    const matchesSearch = item.name?.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const totalPages = Math.ceil(filteredEquipment.length / itemsPerPage);
  const paginatedEquipment = filteredEquipment.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  if (isAuthLoading || !session) return <div className="min-h-screen bg-[#131314]"></div>;

  return (
    <div className="min-h-screen bg-[#131314] text-gray-200 flex flex-col md:flex-row font-sans">
      <CustomAlert alertData={customAlert} setAlertData={setCustomAlert} />
      <StudentSidebar userInfo={userInfo} />

      <main className="flex-1 p-4 md:p-8 overflow-y-auto selection:bg-[#333538]">
        <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-[#333538] gap-4">
          <div>
            <h2 className="text-xl md:text-2xl font-bold text-gray-100 flex items-center gap-2"><Package className="w-5 h-5 text-gray-400" />기자재 목록</h2>
            <p className="text-xs md:text-sm text-gray-400 mt-1">학과에서 보유 중인 모든 기자재의 현황을 확인하세요.</p>
          </div>
          <div className="flex items-center space-x-3 w-full lg:w-auto justify-end">
            {(userInfo?.role === '조교' || userInfo?.role === '근로학생') && (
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

        {/* 필터 & 검색 */}
        <div className="mb-5 flex flex-col gap-3">
          <div className="flex overflow-x-auto gap-2 scrollbar-hide pb-1">
            {getCategoryStats().map(cat => (
              <button key={cat.name} onClick={() => setActiveCategory(cat.name)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition shrink-0 ${activeCategory === cat.name ? 'bg-[#282A2C] text-gray-100 border border-[#44474A]' : 'bg-[#1E1F22] text-gray-400 border border-[#333538]'}`}>
                {cat.label}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input type="text" placeholder="기자재명 검색..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-[#1E1F22] border border-[#333538] text-sm text-gray-100 rounded-xl pl-9 pr-4 py-2.5 outline-none focus:border-[#55585B] transition placeholder:text-gray-600" />
          </div>
        </div>

        {loading ? (
          <div className="py-20 text-center text-gray-500 text-sm">불러오는 중입니다...</div>
        ) : paginatedEquipment.length === 0 ? (
          <div className="p-12 text-center text-gray-500 bg-[#1E1F22] rounded-2xl text-sm">데이터가 없습니다.</div>
        ) : (
          <>
            {/* 모바일 카드 레이아웃 */}
            <div className="md:hidden grid grid-cols-1 sm:grid-cols-2 gap-3">
              {paginatedEquipment.map((item) => (
                <div key={item.id} className="bg-[#1E1F22] border border-[#333538] rounded-2xl overflow-hidden flex gap-3 p-3">
                  <div className="w-20 h-20 bg-[#131314] border border-[#333538] rounded-xl flex items-center justify-center shrink-0">
                    {item.image_url
                      ? <img src={item.image_url} alt={item.name} className="w-full h-full object-contain p-1 rounded-xl" />
                      : <ImageIcon className="w-7 h-7 text-gray-600 opacity-50" />}
                  </div>
                  <div className="flex flex-col justify-between flex-1 min-w-0 py-0.5">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        {item.category && (
                          <span className="px-1.5 py-0.5 text-[10px] font-bold bg-zinc-800 text-gray-400 border border-zinc-700 rounded">{item.category}</span>
                        )}
                        {item.total_count != null && (
                          <span className="text-[10px] font-bold text-gray-500 font-mono">× {item.total_count}</span>
                        )}
                      </div>
                      <p className="text-sm font-bold text-gray-100 leading-snug line-clamp-2">{item.name}</p>
                    </div>
                    <div className="mt-2">
                      <StatusBadges status={item.status} />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* 데스크탑 테이블 레이아웃 */}
            <div className="hidden md:block bg-[#1E1F22] border border-[#333538] rounded-2xl overflow-hidden shadow-xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#333538] bg-[#282A2C] text-xs text-gray-400">
                      <th className="p-4 w-28 text-center">이미지</th>
                      <th className="p-4">기자재명</th>
                      <th className="p-4 w-20 text-center">보유</th>
                      <th className="p-4 w-72">상태</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#333538] text-sm">
                    {paginatedEquipment.map((item) => (
                      <tr key={item.id} className="hover:bg-[#282A2C]/50 transition">
                        <td className="p-4 text-center">
                          <div className="w-20 h-20 bg-[#131314] border border-[#333538] rounded-xl flex items-center justify-center p-1 mx-auto">
                            {item.image_url
                              ? <img src={item.image_url} alt={item.name} className="w-full h-full object-contain" />
                              : <ImageIcon className="w-7 h-7 text-gray-600 opacity-50" />}
                          </div>
                        </td>
                        <td className="p-4">
                          <p className="font-semibold text-gray-100">{item.name}</p>
                          {item.category && <p className="text-xs text-gray-500 mt-0.5">{item.category}</p>}
                        </td>
                        <td className="p-4 text-center font-mono text-gray-300 font-bold">{item.total_count ?? '—'}</td>
                        <td className="p-4">
                          <StatusBadges status={item.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {totalPages > 1 && (
              <div className="flex justify-center items-center gap-3 mt-5">
                <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1}
                  className="px-3 py-1.5 rounded-lg bg-[#1E1F22] border border-[#333538] text-sm disabled:opacity-40 hover:bg-[#282A2C] transition">이전</button>
                <span className="text-gray-400 text-sm font-bold">{currentPage} / {totalPages}</span>
                <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages}
                  className="px-3 py-1.5 rounded-lg bg-[#1E1F22] border border-[#333538] text-sm disabled:opacity-40 hover:bg-[#282A2C] transition">다음</button>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
