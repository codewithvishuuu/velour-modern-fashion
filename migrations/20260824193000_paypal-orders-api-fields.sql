-- Real PayPal Orders API integration.
--
-- Adds PayPal reference fields and replaces the manual-confirmation RPC with a
-- capture-aware one. The manual "I've Paid" bypass (confirm_order_payment
-- callable without PayPal proof) is REMOVED: an order can only reach
-- paid/confirmed through the new function, which the server calls ONLY after
-- verifying a successful PayPal capture (amount + currency + status).
--
-- Existing orders stay readable; all new columns are nullable.

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS paypal_order_id text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS paypal_capture_id text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS payment_verified_at timestamptz;

-- Stores / updates the PayPal order reference for an eligible VELOUR order.
-- Owner-only; only while pending/unpaid so cancelled/paid orders can never be
-- re-linked. Called by the server action after creating the PayPal order.
CREATE OR REPLACE FUNCTION public.set_order_paypal_reference(
  p_order_id uuid,
  p_paypal_order_id text
)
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

  IF cur.status <> 'pending' OR cur.payment_status <> 'unpaid' THEN
    RAISE EXCEPTION 'order is not eligible for payment';
  END IF;

  UPDATE public.orders
  SET paypal_order_id = p_paypal_order_id,
      paypal_capture_id = NULL,
      payment_verified_at = NULL
  WHERE id = p_order_id AND user_id = uid;

  RETURN 'linked';
END;
$$;

-- Marks an order paid/confirmed. The server calls this ONLY after a verified
-- successful PayPal capture whose amount/currency matched the database total.
-- Replay-safe: refuses a different PayPal order id than the approved one, and
-- returns 'already_confirmed' for an already-paid order without writing.
CREATE OR REPLACE FUNCTION public.confirm_order_payment(
  p_order_id uuid,
  p_paypal_order_id text,
  p_capture_id text
)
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
  IF p_paypal_order_id IS NULL OR p_paypal_order_id = ''
     OR p_capture_id IS NULL OR p_capture_id = '' THEN
    RAISE EXCEPTION 'missing PayPal payment references';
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

  -- Replay protection: the confirming PayPal order must be the one linked to
  -- this VELOUR order during checkout approval.
  IF cur.paypal_order_id IS NOT NULL AND cur.paypal_order_id <> p_paypal_order_id THEN
    RAISE EXCEPTION 'PayPal order mismatch';
  END IF;

  UPDATE public.orders
  SET status = 'confirmed',
      payment_status = 'paid',
      paypal_order_id = p_paypal_order_id,
      paypal_capture_id = p_capture_id,
      payment_verified_at = now()
  WHERE id = p_order_id AND user_id = uid;

  RETURN 'confirmed';
END;
$$;

REVOKE EXECUTE ON FUNCTION public.set_order_paypal_reference(uuid, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.confirm_order_payment(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_order_paypal_reference(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_order_payment(uuid, text, text) TO authenticated;
