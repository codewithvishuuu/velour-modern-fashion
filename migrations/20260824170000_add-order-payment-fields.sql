-- PayPal payment support.
--
-- 1. Add payment columns to orders:
--      payment_status: 'unpaid' -> 'paid'
--      payment_method: 'paypal'
--    Existing rows keep their data untouched; the NOT NULL defaults keep every
--    historical order readable.
--
-- 2. Backfill ONLY the new column so legacy orders reflect reality: an order
--    that already reached paid / shipped / delivered was paid under the old
--    bank-transfer flow. No pre-existing column is rewritten.
--
-- 3. Extend the guard_order_cancellation trigger:
--      - allow the payment-confirmation transition pending/unpaid ->
--        confirmed/paid (only ever performed through the server-side
--        confirm_order_payment() function; the RLS UPDATE policy still
--        forbids clients from writing these values directly),
--      - allow cancellation from pending | paid | confirmed,
--      - keep every other field (now including payment_method) immutable to
--        end users.
--
--    NOTE: PayPal.me provides no callback/webhook, so the transition is a
--    MANUAL / DEMO payment confirmation (the customer claims they paid), not
--    cryptographic verification by PayPal.

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'unpaid';

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS payment_method text NOT NULL DEFAULT 'paypal';

UPDATE public.orders
SET payment_status = 'paid'
WHERE status IN ('paid', 'shipped', 'delivered')
  AND payment_status = 'unpaid';

CREATE OR REPLACE FUNCTION public.guard_order_cancellation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  uid uuid := auth.uid();
BEGIN
  -- End-user writes carry a JWT (auth.uid() is not null). Internal
  -- project_admin maintenance has no JWT and is intentionally not subject to
  -- these user-facing transition rules.
  IF uid IS NOT NULL THEN
    -- Allowed status transitions for end users:
    --   pending | paid | confirmed -> cancelled   (cancellation)
    --   pending -> confirmed                     (payment confirmation;
    --                                             requires the matching
    --                                             unpaid -> paid move below)
    IF NEW.status IS DISTINCT FROM OLD.status THEN
      IF NOT (
        (NEW.status = 'cancelled' AND OLD.status IN ('pending', 'paid', 'confirmed'))
        OR
        (NEW.status = 'confirmed' AND OLD.status = 'pending')
      ) THEN
        RAISE EXCEPTION 'illegal order status transition: % -> %', OLD.status, NEW.status;
      END IF;
    END IF;

    -- The only allowed payment_status change is unpaid -> paid, and it may
    -- only happen together with the matching pending -> confirmed transition.
    IF NEW.payment_status IS DISTINCT FROM OLD.payment_status THEN
      IF NOT (
        OLD.payment_status = 'unpaid'
        AND NEW.payment_status = 'paid'
        AND OLD.status = 'pending'
        AND NEW.status = 'confirmed'
      ) THEN
        RAISE EXCEPTION 'illegal payment status transition: % -> %', OLD.payment_status, NEW.payment_status;
      END IF;
    END IF;

    -- Order fields are immutable; only status / payment_status / cancellation
    -- fields may change (each restricted above). payment_method can never be
    -- altered after creation.
    IF NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.items IS DISTINCT FROM OLD.items
       OR NEW.subtotal IS DISTINCT FROM OLD.subtotal
       OR NEW.shipping IS DISTINCT FROM OLD.shipping
       OR NEW.total IS DISTINCT FROM OLD.total
       OR NEW.contact IS DISTINCT FROM OLD.contact
       OR NEW.shipping_address IS DISTINCT FROM OLD.shipping_address
       OR NEW.payment_receipt_url IS DISTINCT FROM OLD.payment_receipt_url
       OR NEW.payment_method IS DISTINCT FROM OLD.payment_method
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'order fields are immutable';
    END IF;

    -- Cancellation fields may only be written together with the cancellation.
    IF NEW.status <> 'cancelled'
       AND (NEW.cancellation_reason IS DISTINCT FROM OLD.cancellation_reason
            OR NEW.canceled_at IS DISTINCT FROM OLD.canceled_at) THEN
      RAISE EXCEPTION 'cancellation fields may only be set while cancelling an order';
    END IF;
  END IF;

  -- Server-stamped cancellation fields.
  IF NEW.status = 'cancelled' THEN
    NEW.canceled_at := COALESCE(NEW.canceled_at, now());
    NEW.canceled_from_status := OLD.status;
  ELSE
    NEW.canceled_at := NULL;
    NEW.canceled_from_status := NULL;
  END IF;

  RETURN NEW;
END;
$$;

-- Controlled payment-confirmation endpoint. Runs as the table owner so it can
-- update the row despite the cancellation-only RLS UPDATE policy, but it
-- performs its own ownership check and eligibility check, and the guard
-- trigger above still constrains exactly what may change. Idempotent: calling
-- it for an already confirmed/paid order returns 'already_confirmed' without
-- writing anything.
CREATE OR REPLACE FUNCTION public.confirm_order_payment(p_order_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  cur public.orders%ROWTYPE;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  SELECT * INTO cur FROM public.orders WHERE id = p_order_id AND user_id = uid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'order not found';
  END IF;

  IF cur.status = 'confirmed' AND cur.payment_status = 'paid' THEN
    RETURN 'already_confirmed';
  END IF;

  IF cur.status <> 'pending' OR cur.payment_status <> 'unpaid' THEN
    RAISE EXCEPTION 'order is not eligible for payment confirmation';
  END IF;

  UPDATE public.orders
  SET status = 'confirmed',
      payment_status = 'paid'
  WHERE id = p_order_id AND user_id = uid;

  RETURN 'confirmed';
END;
$$;

REVOKE EXECUTE ON FUNCTION public.confirm_order_payment(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_order_payment(uuid) TO authenticated;
