"use client";
import React, { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Package, Search, CheckCircle, AlertTriangle, XCircle, Save } from 'lucide-react';

export default function AssetManager() {
  const [assets, setAssets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => { fetchAssets(); }, []);

  const fetchAssets = async () => {
    setLoading(true);
    const { data } = await supabase.from('assets').select('*').order('location');
    setAssets(data || []);
    setLoading(false);
  };

  const updateAsset = async (id: number, field: string, value: any) => {
    await supabase.from('assets').update({ [field]: value }).eq('id', id);
    setAssets(prev => prev.map(a => a.id === id ? { ...a, [field]: value } : a));
  };

  return (
    <div className="p-6 bg-neutral-950 min-h-screen text-neutral-100">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold flex items-center gap-2"><Package className="text-amber-500" /> 재물조사 대장 관리</h1>
        <button onClick={fetchAssets} className="px-4 py-2 bg-neutral-800 rounded-lg text-sm hover:bg-neutral-700">새로고침</button>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden shadow-xl">
        <table className="w-full text-xs md:text-sm">
          <thead className="bg-neutral-800 text-neutral-300">
            <tr>
              <th className="p-3">위치</th>
              <th className="p-3">관리번호</th>
              <th className="p-3">품명/모델명</th>
              <th className="p-3">장부수량</th>
              <th className="p-3">실사수량</th>
              <th className="p-3">상태</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-800">
            {assets.map((a) => (
              <tr key={a.id} className="hover:bg-neutral-800/50">
                <td className="p-3 text-neutral-400">{a.location}</td>
                <td className="p-3 font-mono">{a.managed_id}</td>
                <td className="p-3">{a.name} <br/><span className="text-neutral-500">{a.model_name}</span></td>
                <td className="p-3 text-center">{a.quantity}</td>
                <td className="p-3">
                  <input 
                    type="number" 
                    defaultValue={a.actual_quantity ?? a.quantity}
                    className="w-16 bg-neutral-950 border border-neutral-700 rounded p-1 text-center"
                    onBlur={(e) => updateAsset(a.id, 'actual_quantity', parseInt(e.target.value))}
                  />
                </td>
                <td className="p-3 flex justify-center gap-1">
                  {['정상', '스티커 필요', '없음'].map(status => (
                    <button 
                      key={status}
                      onClick={() => updateAsset(a.id, 'status', status)} 
                      className={`p-2 rounded transition ${a.status === status ? (status === '정상' ? 'bg-green-600' : status === '스티커 필요' ? 'bg-amber-600' : 'bg-red-600') : 'bg-neutral-700'}`}
                      title={status}
                    >
                      {status === '정상' && <CheckCircle size={14}/>}
                      {status === '스티커 필요' && <AlertTriangle size={14}/>}
                      {status === '없음' && <XCircle size={14}/>}
                    </button>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}