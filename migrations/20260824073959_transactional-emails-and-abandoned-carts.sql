-- Transactional email idempotency + abandoned-cart reminder tracking.
--
-- email_logs        — one row per transactional email attempt, keyed by
--                     (email_type, reference_id) so a retried send for the
--                     same logical email is a no-op. Written only by server
--                     code (server actions / edge function / admin client).
--                     RLS is enabled with no user policies: end users cannot
--                     read or write these rows, and no email addresses or
--                     delivery state are exposed.
--
-- cart_abandonments  — one row per user tracking the current abandoned-cart
--                     cycle and which reminders have been sent. Written only
--                     by the abandoned-cart processor edge function. The carts
--                     table itself is left untouched.

CREATE TABLE IF NOT EXISTS public.email_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email_type text NOT NULL,
  reference_id text NOT NULL,
  recipient text NOT NULL,
  subject text NOT NULL,
  status text NOT NULL DEFAULT 'queued',
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  CONSTRAINT email_logs_type_ref_key UNIQUE (email_type, reference_id)
);

CREATE TABLE IF NOT EXISTS public.cart_abandonments (
  user_id uuid PRIMARY KEY,
  cycle_id uuid NOT NULL DEFAULT gen_random_uuid(),
  cart_snapshot jsonb NOT NULL DEFAULT '[]'::jsonb,
  cart_subtotal numeric NOT NULL DEFAULT 0,
  last_activity_at timestamptz NOT NULL DEFAULT now(),
  abandonment_started_at timestamptz NOT NULL DEFAULT now(),
  reminder_1_sent_at timestamptz,
  reminder_2_sent_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.email_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cart_abandonments ENABLE ROW LEVEL SECURITY;

-- No user-facing policies on either table. Server-side code runs with the
-- service role (admin client / edge function), which bypasses RLS, so it can
-- read and write these rows while end users get an implicit deny.
