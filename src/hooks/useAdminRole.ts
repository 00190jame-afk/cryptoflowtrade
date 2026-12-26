import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

export type AdminRole = 'super_admin' | 'admin' | 'user';

interface AdminProfile {
  id: string;
  user_id: string;
  email: string;
  full_name: string | null;
  role: string;
  is_active: boolean;
  primary_invite_code: string | null;
  created_at: string;
  updated_at: string;
}

interface UseAdminRoleReturn {
  role: AdminRole;
  loading: boolean;
  adminProfile: AdminProfile | null;
}

type CacheEntry = { role: AdminRole; profile: AdminProfile | null };
const inflight = new Map<string, Promise<CacheEntry>>();

async function loadRole(userId: string): Promise<CacheEntry> {
  if (inflight.has(userId)) return inflight.get(userId)!;

  const promise = (async () => {
    const { data, error } = await supabase
      .from('admin_profiles')
      .select('id, user_id, email, full_name, role, is_active, primary_invite_code, created_at, updated_at')
      .eq('user_id', userId)
      .eq('is_active', true)
      .maybeSingle();

    if (error) throw error;

    const entry: CacheEntry = data
      ? { role: data.role === 'super_admin' ? 'super_admin' : 'admin', profile: data as AdminProfile }
      : { role: 'user', profile: null };
    return entry;
  })().finally(() => inflight.delete(userId));

  inflight.set(userId, promise);
  return promise;
}

export const useAdminRole = (): UseAdminRoleReturn => {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [state, setState] = useState<{
    userId: string | null;
    role: AdminRole;
    adminProfile: AdminProfile | null;
    loading: boolean;
  }>({ userId: null, role: 'user', adminProfile: null, loading: !!userId });

  useEffect(() => {
    if (!userId) {
      setState({ userId: null, role: 'user', adminProfile: null, loading: false });
      return;
    }

    let cancelled = false;
    setState({ userId, role: 'user', adminProfile: null, loading: true });
    loadRole(userId)
      .then(({ role, profile }) => {
        if (cancelled) return;
        setState({ userId, role, adminProfile: profile, loading: false });
      })
      .catch((err) => {
        console.error('Error checking admin role:', err);
        if (!cancelled) {
          setState({ userId, role: 'user', adminProfile: null, loading: false });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const stateMatchesUser = state.userId === userId;
  return {
    role: stateMatchesUser ? state.role : 'user',
    loading: userId ? !stateMatchesUser || state.loading : false,
    adminProfile: stateMatchesUser ? state.adminProfile : null,
  };
};
