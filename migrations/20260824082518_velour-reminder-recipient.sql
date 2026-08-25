-- Combined recipient lookup (email + name) for the abandoned-cart reminder
-- processor. Replaces the email-only helper with a single JSONB return so the
-- edge function makes one call per user. Same SECURITY DEFINER + admin-only
-- EXECUTE model.

CREATE OR REPLACE FUNCTION public.velour_reminder_recipient(user_id uuid)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = auth, public
AS $$
  SELECT jsonb_build_object(
    'email', email,
    'name', COALESCE(profile->>'name', '')
  )
  FROM auth.users
  WHERE id = user_id
$$;

REVOKE EXECUTE ON FUNCTION public.velour_reminder_recipient(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.velour_reminder_recipient(uuid) TO project_admin, postgres;

-- Drop the superseded email-only helper.
DROP FUNCTION IF EXISTS public.velour_user_email(uuid);
