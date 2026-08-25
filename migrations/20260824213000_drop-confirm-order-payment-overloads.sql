-- Removes every remaining overload of confirm_order_payment, including the
-- legacy single-argument manual-confirmation version that survived
-- 20260824210000 because CREATE OR REPLACE with a different argument list
-- creates an overload rather than replacing the original.
--
-- After this migration NO database entry point can mark an order paid except:
--   1. lib/payment-actions.ts after a verified PayPal capture, and
--   2. app/api/webhooks/paypal after webhook signature verification.

DROP FUNCTION IF EXISTS public.confirm_order_payment(uuid);
DROP FUNCTION IF EXISTS public.confirm_order_payment(uuid, text, text);
