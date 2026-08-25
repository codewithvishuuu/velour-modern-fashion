-- Follow-up to 20260824170000_add-order-payment-fields.sql.
--
-- The existing orders_status_check CHECK constraint predates the new
-- payment-aware lifecycle and rejects status = 'confirmed'. Replace it with
-- the full lifecycle set while keeping every legacy value valid:
--   pending -> confirmed -> shipped -> delivered   (+ cancelled)
-- Legacy 'paid' rows remain readable and are still accepted by the guard
-- trigger's cancellation rules.
--
-- Also constrain the new payment_status column to its two legal values.

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_status_check;

ALTER TABLE public.orders ADD CONSTRAINT orders_status_check
  CHECK (status = ANY (ARRAY[
    'pending'::text,
    'paid'::text,      -- legacy value; no longer produced by the app
    'confirmed'::text,
    'shipped'::text,
    'delivered'::text,
    'cancelled'::text
  ]));

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_payment_status_check;

ALTER TABLE public.orders ADD CONSTRAINT orders_payment_status_check
  CHECK (payment_status = ANY (ARRAY['unpaid'::text, 'paid'::text]));
