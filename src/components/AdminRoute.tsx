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
  const [accessAllowed, setAccessAllowed] = useState<boolean | null>(null);

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      setAccessAllowed(false);
      return;
    }

    let cancelled = false;
    setAccessAllowed(null);

    void (async () => {
      try {
        const { data, error } = requiredRole === 'super_admin'
          ? await supabase.rpc('is_super_admin')
          : await supabase.rpc('is_admin');
        if (cancelled) return;
        setAccessAllowed(!error && data === true);
      } catch {
        if (!cancelled) setAccessAllowed(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authLoading, requiredRole, user?.id]);

  if (authLoading || accessAllowed === null) {
    return <PageLoader />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!accessAllowed) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
};
