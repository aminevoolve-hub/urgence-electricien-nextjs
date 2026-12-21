-- =============================================================================
-- DEMO SEED DATA — for development / demo environments only.
-- Branch addresses, coordinates and phone numbers are PLACEHOLDERS: replace them
-- with the real ones from the admin dashboard (Branches) before going live.
-- Staff accounts are NOT created here (no credentials in SQL); run
--   npm run seed:users   (scripts/create-demo-users.mjs)
-- =============================================================================

insert into public.organizations (id, slug, name, legal_name, default_locale)
values ('00000000-0000-4000-8000-000000000001', 'quince', 'Quince', 'Quince SARL (demo)', 'fr')
on conflict (id) do nothing;

insert into public.organization_settings (
  organization_id, app_name, primary_color, secondary_color, background_color,
  font_heading, font_body, support_email, support_phone,
  mad_per_point, points_per_step, min_purchase_mad, points_expiry_months, welcome_bonus_points)
values ('00000000-0000-4000-8000-000000000001', 'Quince Rewards', '#2F2A24', '#B08D57', '#F6F1EA',
        'Playfair Display', 'Inter', 'contact@example.com', '+212500000000',
        10, 1, 20, 12, 10)
on conflict (organization_id) do nothing;

-- Opening hours shared by the demo branches
with h as (select '{"mon":[["07:30","23:00"]],"tue":[["07:30","23:00"]],"wed":[["07:30","23:00"]],"thu":[["07:30","23:00"]],"fri":[["07:30","23:30"]],"sat":[["08:00","23:30"]],"sun":[["08:00","22:00"]]}'::jsonb as v)
insert into public.branches (id, organization_id, code, name, address_line, city, latitude, longitude, phone, email, opening_hours)
select b.id::uuid, '00000000-0000-4000-8000-000000000001', b.code, b.name, b.address, b.city, b.lat, b.lng, b.phone, b.email, h.v
from h, (values
  ('00000000-0000-4000-8000-0000000000b1', 'CASA-MAARIF', 'Quince Maârif',       '[Demo] Boulevard Al Massira, Maârif', 'Casablanca', 33.5850, -7.6320, '+212522000001', 'maarif@example.com'),
  ('00000000-0000-4000-8000-0000000000b2', 'CASA-ANFA',   'Quince Anfa',         '[Demo] Boulevard d''Anfa',            'Casablanca', 33.5890, -7.6400, '+212522000002', 'anfa@example.com'),
  ('00000000-0000-4000-8000-0000000000b3', 'RABAT-AGDAL', 'Quince Agdal',        '[Demo] Avenue de France, Agdal',      'Rabat',      33.9990, -6.8500, '+212537000003', 'agdal@example.com'),
  ('00000000-0000-4000-8000-0000000000b4', 'MRK-GUELIZ',  'Quince Guéliz',       '[Demo] Avenue Mohammed V, Guéliz',    'Marrakech',  31.6370, -8.0100, '+212524000004', 'gueliz@example.com'),
  ('00000000-0000-4000-8000-0000000000b5', 'TNG-CENTRE',  'Quince Tanger Centre','[Demo] Boulevard Pasteur',            'Tanger',     35.7780, -5.8120, '+212539000005', 'tanger@example.com')
) as b(id, code, name, address, city, lat, lng, phone, email)
on conflict (id) do nothing;

insert into public.products (organization_id, sku, name_i18n, category, price_mad) values
  ('00000000-0000-4000-8000-000000000001', 'ESP',  '{"fr":"Espresso","ar":"إسبريسو","en":"Espresso"}', 'coffee', 15),
  ('00000000-0000-4000-8000-000000000001', 'CAP',  '{"fr":"Cappuccino","ar":"كابتشينو","en":"Cappuccino"}', 'coffee', 25),
  ('00000000-0000-4000-8000-000000000001', 'LAT',  '{"fr":"Latte","ar":"لاتيه","en":"Latte"}', 'coffee', 28),
  ('00000000-0000-4000-8000-000000000001', 'TRK',  '{"fr":"Café turc","ar":"قهوة تركية","en":"Turkish coffee"}', 'coffee', 22),
  ('00000000-0000-4000-8000-000000000001', 'CHZ',  '{"fr":"Cheesecake","ar":"تشيز كيك","en":"Cheesecake"}', 'dessert', 40),
  ('00000000-0000-4000-8000-000000000001', 'BRW',  '{"fr":"Brownie","ar":"براوني","en":"Brownie"}', 'dessert', 30)
on conflict (organization_id, sku) do nothing;

insert into public.rewards (organization_id, name_i18n, description_i18n, type, points_cost, value, sort_order) values
  ('00000000-0000-4000-8000-000000000001',
   '{"fr":"Espresso offert","ar":"إسبريسو مجاني","en":"Free espresso"}',
   '{"fr":"Un espresso de votre choix.","ar":"إسبريسو من اختيارك.","en":"An espresso of your choice."}',
   'free_item', 30, null, 1),
  ('00000000-0000-4000-8000-000000000001',
   '{"fr":"Boisson chaude offerte","ar":"مشروب ساخن مجاني","en":"Free hot drink"}',
   '{"fr":"Cappuccino, latte ou café turc.","ar":"كابتشينو أو لاتيه أو قهوة تركية.","en":"Cappuccino, latte or Turkish coffee."}',
   'free_item', 50, null, 2),
  ('00000000-0000-4000-8000-000000000001',
   '{"fr":"Dessert offert","ar":"حلوى مجانية","en":"Free dessert"}',
   '{"fr":"Une part de cheesecake ou un brownie.","ar":"قطعة تشيز كيك أو براوني.","en":"A slice of cheesecake or a brownie."}',
   'free_item', 80, null, 3),
  ('00000000-0000-4000-8000-000000000001',
   '{"fr":"-20 % sur l''addition","ar":"خصم 20٪ على الفاتورة","en":"20% off your bill"}',
   '{"fr":"Valable dès 100 MAD d''achat.","ar":"صالح ابتداءً من 100 درهم.","en":"Valid on bills of 100 MAD or more."}',
   'discount_percent', 150, 20, 4);
update public.rewards set min_purchase_mad = 100
 where organization_id = '00000000-0000-4000-8000-000000000001' and type = 'discount_percent';

insert into public.promotions (organization_id, name, title_i18n, description_i18n, type, multiplier, days_of_week, starts_at)
values ('00000000-0000-4000-8000-000000000001', 'Double points du lundi',
        '{"fr":"Lundi double points","ar":"نقاط مضاعفة يوم الاثنين","en":"Double-points Monday"}',
        '{"fr":"Tous vos achats rapportent 2× plus de points le lundi.","ar":"كل مشترياتك تمنحك ضعف النقاط يوم الاثنين.","en":"Every purchase earns 2× points on Mondays."}',
        'multiplier', 2, array[1]::smallint[], now() - interval '1 day');

insert into public.promotions (organization_id, name, title_i18n, description_i18n, type, show_in_app, starts_at)
values ('00000000-0000-4000-8000-000000000001', 'Bienvenue',
        '{"fr":"Bienvenue chez Quince","ar":"مرحبا بكم في كوينس","en":"Welcome to Quince"}',
        '{"fr":"10 points offerts à l''inscription.","ar":"10 نقاط هدية عند التسجيل.","en":"10 points offered when you sign up."}',
        'banner', true, now() - interval '1 day');
