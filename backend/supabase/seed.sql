-- Seed the public.products table from the committed catalogue
-- (frontend/lib/generated-products.ts). Apply after backend/supabase/schema.sql.
-- Safe to re-run: rows are upserted by id.

insert into public.products
  (id, name, category, subcategory, price, compare_at_price, description,
   sizes, images, featured, is_new, trending, created_at)
values
  ('silk-slip-dress', 'Silk Slip Dress', 'women', 'Dresses', 185, null, 'A bias-cut silk slip dress with adjustable straps and a fluid midi length that moves effortlessly from day to evening.', array['XS', 'S', 'M', 'L', 'XL']::text[], '{"primary":"/images/products/silk-slip-dress-1.jpg","hover":"/images/products/silk-slip-dress-2.jpg"}'::jsonb, true, false, false, timestamp with time zone '2026-01-01 00:00:00+00' + interval '0 minute'),
  ('oversized-wool-coat', 'Oversized Wool Coat', 'women', 'Outerwear', 295, null, 'An oversized double-faced wool coat with dropped shoulders and a clean hidden closure — designed to layer over everything.', array['XS', 'S', 'M', 'L', 'XL']::text[], '{"primary":"/images/products/oversized-wool-coat-1.jpg","hover":"/images/products/oversized-wool-coat-2.jpg"}'::jsonb, true, false, true, timestamp with time zone '2026-01-01 00:00:00+00' + interval '1 minute'),
  ('cashmere-sweater', 'Cashmere Sweater', 'women', 'Knitwear', 225, null, 'Grade-A Mongolian cashmere knitted to a relaxed mid-weight gauge with ribbed cuffs and a softly rounded neckline.', array['XS', 'S', 'M', 'L', 'XL']::text[], '{"primary":"/images/products/cashmere-sweater-1.jpg","hover":"/images/products/cashmere-sweater-2.jpg"}'::jsonb, true, false, false, timestamp with time zone '2026-01-01 00:00:00+00' + interval '2 minute'),
  ('wide-leg-trousers', 'Wide-Leg Trousers', 'women', 'Trousers', 155, null, 'Fluid high-rise tailoring in a crease-resistant twill, falling into an elongating wide leg with a pressed front crease.', array['XS', 'S', 'M', 'L', 'XL']::text[], '{"primary":"/images/products/wide-leg-trousers-1.jpg","hover":"/images/products/wide-leg-trousers-2.jpg"}'::jsonb, false, false, true, timestamp with time zone '2026-01-01 00:00:00+00' + interval '3 minute'),
  ('denim-blazer', 'Denim + Blazer', 'women', 'Outerwear', 265, null, 'A sharp tailored blazer layered over straight-leg denim — an effortless two-piece statement in premium fabrics.', array['XS', 'S', 'M', 'L', 'XL']::text[], '{"primary":"/images/products/denim-blazer-1.jpg","hover":"/images/products/denim-blazer-2.jpg"}'::jsonb, false, false, true, timestamp with time zone '2026-01-01 00:00:00+00' + interval '4 minute'),
  ('oxford-shirt', 'Oxford Shirt', 'men', 'Shirts', 115, null, 'A garment-washed oxford in yarn-dyed cotton with a button-down collar that behaves — soft from the first wear.', array['XS', 'S', 'M', 'L', 'XL']::text[], '{"primary":"/images/products/oxford-shirt-1.jpg","hover":"/images/products/oxford-shirt-2.jpg"}'::jsonb, true, false, false, timestamp with time zone '2026-01-01 00:00:00+00' + interval '5 minute'),
  ('wool-overcoat', 'Wool Overcoat', 'men', 'Outerwear', 345, null, 'An Italian wool-blend overcoat with a clean notch lapel and concealed placket, cut long and lean for tailoring or denim alike.', array['XS', 'S', 'M', 'L', 'XL']::text[], '{"primary":"/images/products/wool-overcoat-1.jpg","hover":"/images/products/wool-overcoat-2.jpg"}'::jsonb, true, false, true, timestamp with time zone '2026-01-01 00:00:00+00' + interval '6 minute'),
  ('fisherman-knit', 'Fisherman Knit', 'men', 'Knitwear', 195, null, 'A chunky cable-knit sweater in undyed lambswool, inspired by classic fisherman arans and built to last seasons.', array['XS', 'S', 'M', 'L', 'XL']::text[], '{"primary":"/images/products/fisherman-knit-1.jpg","hover":"/images/products/fisherman-knit-2.jpg"}'::jsonb, false, false, true, timestamp with time zone '2026-01-01 00:00:00+00' + interval '7 minute'),
  ('essential-t-shirt', 'Essential T-Shirt', 'men', 'Tops', 65, null, 'A heavyweight organic cotton tee with a structured collar and boxy fit — the quiet foundation of every wardrobe.', array['XS', 'S', 'M', 'L', 'XL']::text[], '{"primary":"/images/products/essential-t-shirt-1.jpg","hover":"/images/products/essential-t-shirt-2.jpg"}'::jsonb, false, false, false, timestamp with time zone '2026-01-01 00:00:00+00' + interval '8 minute'),
  ('pleated-trousers', 'Pleated Trousers', 'men', 'Trousers', 135, null, 'Double-pleated trousers in a dry cotton twill with an extended waistband tab and a tapered, elegant leg.', array['XS', 'S', 'M', 'L', 'XL']::text[], '{"primary":"/images/products/pleated-trousers-1.jpg","hover":"/images/products/pleated-trousers-2.jpg"}'::jsonb, false, false, false, timestamp with time zone '2026-01-01 00:00:00+00' + interval '9 minute')
on conflict (id) do update set
  name = excluded.name,
  category = excluded.category,
  subcategory = excluded.subcategory,
  price = excluded.price,
  compare_at_price = excluded.compare_at_price,
  description = excluded.description,
  sizes = excluded.sizes,
  images = excluded.images,
  featured = excluded.featured,
  is_new = excluded.is_new,
  trending = excluded.trending;
