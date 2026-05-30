"use client";

import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

export default function Dashboard() {
  const [session, setSession] = useState<any>(null);
  const [rentalsList, setRentalsList] = useState<any[]>([]);
  const [loginError, setLoginError] = useState<string>('');

  useEffect(() => {
    const validateSession = async (currentSession: any) => {
      if (currentSession) {
        const userName = currentSession.user.user_metadata.full_name || '';
        
        if (!userName.startsWith('사진')) {
          await supabase.auth.signOut();
          setSession(null);
          setLoginError('접근 권한이 없습니다. 학과 계정(이름 앞에 "사진" 포함)으로 로그인해주세요.');
          return;
        }
        
        setLoginError('');
        setSession(currentSession);
        fetchMyRentals();
      } else {
        setSession(null);
      }
    };

    supabase.auth.getSession().then(({ data: { session } }) => {
      validateSession(session);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      validateSession(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  const fetchMyRentals = async () => {
    const { data } = await supabase
      .from('equipment_rentals')
      .select('*')
      .order('created_at', { ascending: false });
    
    setRentalsList(data || []);
  };

  const handleLogin = async () => {
    setLoginError('');
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
      },
    });
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
  };

  if (!session) {
    return (
      <div className="min-h-screen bg-[#0B0F19] flex items-center justify-center">
        <div className="bg-[#111827] border border-slate-800 p-8 rounded-2xl text-center w-80 shadow-xl">
          <h1 className="text-xl font-bold text-white mb-2">SHINGU PHOTO</h1>
          <p className="text-sm text-slate-400 mb-8">사진영상콘텐츠과 예약시스템</p>
          
          {loginError && (
            <div className="mb