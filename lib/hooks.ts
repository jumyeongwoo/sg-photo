import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

export function useStudentAuth(setCustomAlert: any) {
  const [session, setSession] = useState<any>(null);
  const [userInfo, setUserInfo] = useState<any>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);

  useEffect(() => {
    const validateSession = async (currentSession: any) => {
      if (currentSession) {
        const userEmail = currentSession.user.email;
        const { data: userData, error } = await supabase
          .from('users')
          .select('name, student_id, grade, class_name, role, penalty_end_date')
          .ilike('email', userEmail)
          .single();

        if (error || !userData) {
          await supabase.auth.signOut();
          setSession(null);
          setCustomAlert({ show: true, message: '시스템에 등록되지 않은 이메일입니다.\n관리자에게 문의해주세요.', type: 'alert' });
          setIsAuthLoading(false);
          return;
        }

        const gradeNum = String(userData.grade || '');
        const classStr = userData.class_name || '';
        const isNumericGrade = gradeNum !== '' && !isNaN(Number(gradeNum));

        setUserInfo({
          prefix: !isNumericGrade ? '' : (classStr ? `[${gradeNum}학년/${classStr}반] ` : `[${gradeNum}] `),
          name: userData.name || '사용자',
          studentId: ` (${userData.student_id || ''})`,
          rawStudentId: userData.student_id || '',
          role: userData.role || '학생',
          grade: gradeNum,
          className: classStr,
          penaltyEndDate: userData.penalty_end_date,
        });
        setSession(currentSession);
      } else {
        setSession(null);
        setUserInfo(null);
      }
      setIsAuthLoading(false);
    };

    supabase.auth.getSession().then(({ data: { session } }) => { validateSession(session); });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => { validateSession(session); });
    return () => subscription.unsubscribe();
  }, [setCustomAlert]);

  return { session, userInfo, isAuthLoading };
}

export function useAdminAuth() {
  const [userInfo, setUserInfo] = useState<any>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);

  useEffect(() => {
    const validate = async (session: any) => {
      if (!session) { window.location.href = '/'; return; }
      const { data, error } = await supabase
        .from('users')
        .select('name, student_id, grade, class_name, role')
        .ilike('email', session.user.email)
        .single();

      if (error || !data || (data.role !== '조교' && data.role !== '근로학생')) {
        window.location.href = '/';
        return;
      }

      const gradeStr = String(data.grade || '');
      const isNumericGrade = gradeStr !== '' && !isNaN(Number(gradeStr));

      setUserInfo({
        prefix: !isNumericGrade ? '' : (data.class_name ? `[${gradeStr}학년/${data.class_name}반] ` : `[${gradeStr}] `),
        name: data.name || '사용자',
        studentId: ` (${data.student_id || ''})`,
        rawStudentId: data.student_id || '',
        role: data.role || '조교',
        grade: String(data.grade || ''),
        className: data.class_name || '',
      });
      setIsAuthLoading(false);
    };

    supabase.auth.getSession().then(({ data: { session } }) => validate(session));
  }, []);

  return { userInfo, isAuthLoading };
}

export function useLogout() {
  return useCallback(async () => {
    await supabase.auth.signOut();
    window.location.href = '/';
  }, []);
}
