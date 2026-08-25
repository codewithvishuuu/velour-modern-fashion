-- Order cancellation hardening.
--
-- 1. Record which status an order was cancelled from so the UI can show the
--    correct post-cancellation messaging (e.g. the refund note only for paid
--    orders).
-- 2. Tighten the user UPDATE policy so the only status value a user may write
--    is 'cancelled'. Users can never move an order to paid / shipped /
--    delivered, or otherwise change status arbitrarily.
-- 3. Enforce the cancellation state machine with a BEFORE UPDATE guard
--    trigger. RLS policies cannot compare OLD vs NEW values, so the trigger is
--    the correct place for the pending|paid -> cancelled transition rule.

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS canceled_from_status text;

DROP POLICY IF EXISTS "orders_update_own_cancel" ON public.orders;

CREATE POLICY "orders_update_own_cancel"
ON public.orders
FOR UPDATE TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id AND status = 'cancelled');

CREATE OR REPLACE FUNCTION public.guard_order_cancellation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  uid uuid := auth.uid();
BEGIN
  -- End-user writes carry a JWT (auth.uid() is not null). Internal
  -- project_admin maintenance (e.g. marking an order paid after receipt
  -- review) has no JWT and is intentionally not subject to these
  -- user-facing transition rules.
  IF uid IS NOT NULL THEN
    -- The only transition a user may perform is pending|paid -> cancelled.
    IF NEW.status IS DISTINCT FROM OLD.status THEN
      IF NOT (NEW.status = 'cancelled' AND OLD.status IN ('pending', 'paid')) THEN
        RAISE EXCEPTION 'illegal order status transition: % -> %', OLD.status, NEW.status;
      END IF;
    END IF;

    -- Order fields are immutable; only status / cancellation fields may change.
    IF NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.items IS DISTINCT FROM OLD.items
       OR NEW.subtotal IS DISTINCT FROM OLD.subtotal
       OR NEW.shipping IS DISTINCT FROM OLD.shipping
       OR NEW.total IS DISTINCT FROM OLD.total
       OR NEW.contact IS DISTINCT FROM OLD.contact
       OR NEW.shipping_address IS DISTINCT FROM OLD.shipping_address
       OR NEW.payment_receipt_url IS DISTINCT FROM OLD.payment_receipt_url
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

DROP TRIGGER IF EXISTS guard_order_cancellation ON public.orders;

CREATE TRIGGER guard_order_cancellation
BEFORE UPDATE ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.guard_order_cancellation();
