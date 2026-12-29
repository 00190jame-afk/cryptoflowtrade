import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { AdminRole } from '@/hooks/useAdminRole';
import { useAuth } from '@/contexts/AuthContext';
import { PageLoader } from '@/components/ui/page-loader';
import { supabase } from '@/integrations/supabase/client';

interface AdminRouteProps {
  children: React.ReactNode;
  requiredRole: AdminRole;
}

export const AdminRoute = ({ children, requiredRole }: AdminRouteProps) => {
  const { user, loading: authLoading } = useAuth();
  const [accessCheck, setAccessCheck] = useState<{ userId: string | null; allowed: boolean | null }>({
    userId: null,
    allowed: null,
  });

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      setAccessCheck({ userId: null, allowed: false });
      return;
    }

    let cancelled = false;
    setAccessCheck({ userId: user.id, allowed: null });

    void (async () => {
      try {
        const { data, error } = requiredRole === 'super_admin'
          ? await supabase.rpc('is_super_admin')
          : await supabase.rpc('is_admin');
        if (cancelled) return;
        setAccessCheck({ userId: user.id, allowed: !error && data === true });
      } catch {
        if (!cancelled) setAccessCheck({ userId: user.id, allowed: false });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authLoading, requiredRole, user?.id]);

  if (authLoading || (user && (accessCheck.userId !== user.id || accessCheck.allowed === null))) {
    return <PageLoader />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!accessCheck.allowed) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
};
