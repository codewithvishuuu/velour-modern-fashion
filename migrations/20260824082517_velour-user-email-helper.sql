-- Server-side lookup of an auth user's email for the abandoned-cart reminder
-- processor (edge function / admin client).
--
-- SECURITY DEFINER so the scheduled processor can read the recipient email
-- from auth.users. EXECUTE is revoked from PUBLIC / anon / authenticated —
-- only project_admin / postgres (the service-role paths) may call it, so end
-- users can never enumerate emails through this function.

CREATE OR REPLACE FUNCTION public.velour_user_email(user_id uuid)
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = auth, public
AS $$
  SELECT email FROM auth.users WHERE id = user_id
$$;

REVOKE EXECUTE ON FUNCTION public.velour_user_email(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.velour_user_email(uuid) TO project_admin, postgres;
