-- Admin profile roles and activation can only be changed by an active Super Admin.
DROP POLICY IF EXISTS admin_profiles_update ON public.admin_profiles;
CREATE POLICY admin_profiles_update
ON public.admin_profiles
FOR UPDATE
TO authenticated
USING ((SELECT public.is_super_admin()))
WITH CHECK ((SELECT public.is_super_admin()));

-- Keep invite-code visibility and management scoped to active administrators.
DROP POLICY IF EXISTS invite_select ON public.invite_codes;
DROP POLICY IF EXISTS invite_admin_insert ON public.invite_codes;
DROP POLICY IF EXISTS invite_admin_update ON public.invite_codes;
DROP POLICY IF EXISTS invite_admin_delete ON public.invite_codes;

CREATE POLICY invite_select
ON public.invite_codes
FOR SELECT
TO authenticated
USING (
  (SELECT public.is_super_admin())
  OR (
    (SELECT public.is_any_admin())
    AND created_by = (SELECT auth.uid())
  )
);

CREATE POLICY invite_admin_insert
ON public.invite_codes
FOR INSERT
TO authenticated
WITH CHECK (
  (SELECT public.is_any_admin())
  AND (
    (SELECT public.is_super_admin())
    OR created_by = (SELECT auth.uid())
  )
);

CREATE POLICY invite_admin_update
ON public.invite_codes
FOR UPDATE
TO authenticated
USING (
  (SELECT public.is_any_admin())
  AND (
    (SELECT public.is_super_admin())
    OR created_by = (SELECT auth.uid())
  )
)
WITH CHECK (
  (SELECT public.is_any_admin())
  AND (
    (SELECT public.is_super_admin())
    OR created_by = (SELECT auth.uid())
  )
);

CREATE POLICY invite_admin_delete
ON public.invite_codes
FOR DELETE
TO authenticated
USING (
  (SELECT public.is_any_admin())
  AND (
    (SELECT public.is_super_admin())
    OR created_by = (SELECT auth.uid())
  )
);

-- Create and persist a referral code in one authorized operation.
CREATE OR REPLACE FUNCTION public.admin_create_invite_code()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $function$
DECLARE
  v_code text;
  v_admin_name text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_any_admin() THEN
    RAISE EXCEPTION 'Only an active admin can create invite codes';
  END IF;

  v_code := public.generate_invite_code();
  SELECT ap.full_name
  INTO v_admin_name
  FROM public.admin_profiles ap
  WHERE ap.user_id = auth.uid()
    AND ap.is_active = true;

  INSERT INTO public.invite_codes (
    code,
    created_by,
    max_uses,
    current_uses,
    expires_at,
    is_active,
    admin_name
  ) VALUES (
    v_code,
    auth.uid(),
    100,
    0,
    now() + interval '1 year',
    true,
    v_admin_name
  );

  RETURN v_code;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.generate_invite_code() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_create_invite_code() TO authenticated;
