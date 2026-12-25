CREATE OR REPLACE FUNCTION public.admin_create_invite_code()
RETURNS text
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, extensions
AS $function$
DECLARE
  v_code text;
  v_random bytea;
  v_index integer;
  v_admin_name text;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1
    FROM public.admin_profiles ap
    WHERE ap.user_id = auth.uid()
      AND ap.is_active = true
  ) THEN
    RAISE EXCEPTION 'Only an active admin can create invite codes';
  END IF;

  SELECT ap.full_name
  INTO v_admin_name
  FROM public.admin_profiles ap
  WHERE ap.user_id = auth.uid()
    AND ap.is_active = true;

  LOOP
    v_code := '';
    v_random := extensions.gen_random_bytes(8);
    FOR v_index IN 0..7 LOOP
      v_code := v_code || substr(
        '23456789ABCDEFGHJKLMNPQRSTUVWXYZ',
        (get_byte(v_random, v_index) % 32) + 1,
        1
      );
    END LOOP;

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
    )
    ON CONFLICT (code) DO NOTHING;

    IF FOUND THEN
      RETURN v_code;
    END IF;
  END LOOP;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.admin_create_invite_code() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_create_invite_code() TO authenticated;
