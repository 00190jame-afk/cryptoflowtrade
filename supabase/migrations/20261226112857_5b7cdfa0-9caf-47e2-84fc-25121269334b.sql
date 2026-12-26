CREATE OR REPLACE FUNCTION public.super_admin_promote_user(p_email text, p_role text)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_email text := lower(trim(coalesce(p_email, '')));
  v_role text := lower(trim(coalesce(p_role, '')));
  v_user_id uuid;
  v_full_name text;
  v_profile_email text;
  v_profile_count integer;
  v_invite_code text;
  v_existing_admin boolean := false;
  v_random bytea;
  v_index integer;
BEGIN
  IF auth.uid() IS NULL OR NOT coalesce(public.is_super_admin(), false) THEN
    RAISE EXCEPTION 'Only an active Super Admin can promote accounts';
  END IF;

  IF v_email = '' THEN
    RAISE EXCEPTION 'Enter the email address of an existing account';
  END IF;

  IF v_role NOT IN ('admin', 'super_admin') THEN
    RAISE EXCEPTION 'Role must be admin or super_admin';
  END IF;

  SELECT count(*)::integer
  INTO v_profile_count
  FROM public.profiles p
  WHERE lower(trim(coalesce(p.email, ''))) = v_email;

  IF v_profile_count = 0 THEN
    RAISE EXCEPTION 'No existing account was found for this email';
  ELSIF v_profile_count > 1 THEN
    RAISE EXCEPTION 'More than one account matches this email; contact support to resolve the duplicate';
  END IF;

  SELECT p.user_id, p.email, p.full_name
  INTO v_user_id, v_profile_email, v_full_name
  FROM public.profiles p
  WHERE lower(trim(coalesce(p.email, ''))) = v_email
  LIMIT 1;

  IF v_user_id = auth.uid() THEN
    RAISE EXCEPTION 'You cannot change your own admin role from this screen';
  END IF;

  SELECT ap.primary_invite_code
  INTO v_invite_code
  FROM public.admin_profiles ap
  WHERE ap.user_id = v_user_id;
  v_existing_admin := FOUND;

  IF v_invite_code IS NULL OR NOT EXISTS (
    SELECT 1
    FROM public.invite_codes ic
    WHERE ic.code = v_invite_code
      AND ic.created_by = v_user_id
  ) THEN
    LOOP
      v_invite_code := '';
      v_random := extensions.gen_random_bytes(8);
      FOR v_index IN 0..7 LOOP
        v_invite_code := v_invite_code || substr(
          '23456789ABCDEFGHJKLMNPQRSTUVWXYZ',
          (get_byte(v_random, v_index) % 32) + 1,
          1
        );
      END LOOP;

      INSERT INTO public.invite_codes (
        code,
        created_by,
        max_uses,
        expires_at,
        admin_name
      ) VALUES (
        v_invite_code,
        v_user_id,
        100,
        now() + interval '1 year',
        v_full_name
      )
      ON CONFLICT (code) DO NOTHING;

      EXIT WHEN FOUND;
    END LOOP;
  END IF;

  INSERT INTO public.admin_profiles (
    user_id,
    email,
    full_name,
    role,
    is_active,
    primary_invite_code
  ) VALUES (
    v_user_id,
    coalesce(v_profile_email, v_email),
    v_full_name,
    v_role,
    true,
    v_invite_code
  )
  ON CONFLICT (user_id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = coalesce(EXCLUDED.full_name, public.admin_profiles.full_name),
    role = EXCLUDED.role,
    is_active = true,
    primary_invite_code = EXCLUDED.primary_invite_code,
    updated_at = now();

  RETURN jsonb_build_object(
    'success', true,
    'email', coalesce(v_profile_email, v_email),
    'role', v_role,
    'invite_code', v_invite_code,
    'already_admin', v_existing_admin
  );
END;
$function$;
