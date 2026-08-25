-- Security hardening for PayPal payment confirmation.
--
-- The confirm_order_payment / set_order_paypal_reference RPCs were granted to
-- `authenticated`, but Postgres cannot verify with PayPal that a capture
-- actually happened. A malicious owner knowing their paypal_order_id (it
-- appears in the approval redirect URL) could invoke the RPC directly with a
-- fabricated capture id and mark their own order paid WITHOUT paying.
--
-- Fix: remove these RPCs entirely. The only writers of paid/confirmed are:
--   1. lib/payment-actions.ts — AFTER a server-side PayPal capture returns
--      COMPLETED and amount/currency match the database total.
--   2. app/api/webhooks/paypal — AFTER official webhook signature
--      verification succeeds.
-- Both use constrained updates (status='pending' AND payment_status='unpaid')
-- via the project-admin key, so cancelled/shipped/delivered/paid orders can
-- never be modified and duplicate deliveries are no-ops.

DROP FUNCTION IF EXISTS public.confirm_order_payment(uuid, text, text);
DROP FUNCTION IF EXISTS public.set_order_paypal_reference(uuid, text);
