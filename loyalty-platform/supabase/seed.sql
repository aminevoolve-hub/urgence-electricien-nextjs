-- =============================================================================
-- DEMO SEED DATA for development and demo environments.
-- Branches, opening hours, phone and the loyalty offer are Quince's own, as
-- published on quince.ma: three shops, and "Cinq achats, un chocolat offert"
-- (one stamp per purchase; after the fifth, a Quince chocolate bar is free).
-- Map coordinates are not published there: add them in Admin → Succursales so
-- the app can sort shops by distance (directions work without them).
-- Staff accounts are NOT created here (no credentials in SQL); run
--   npm run seed:users   (scripts/create-demo-users.mjs)
-- =============================================================================

insert into public.organizations (id, slug, name, legal_name, default_locale)
values ('00000000-0000-4000-8000-000000000001', 'quince', 'Quince', 'Quince Coffee & Chocolat', 'fr')
on conflict (id) do nothing;

insert into public.organization_settings (
  organization_id, app_name, primary_color, secondary_color, background_color,
  font_heading, font_body, support_phone, terms_url, privacy_url,
  earn_mode, mad_per_point, points_per_step, min_purchase_mad, points_expiry_months, welcome_bonus_points)
values ('00000000-0000-4000-8000-000000000001', 'Quince', '#640A35', '#F2C14E', '#F7F3E0',
        'Anton', 'Jost', '+212666667102', null, null,
        'visit', 10, 1, 0, null, 0)
on conflict (organization_id) do nothing;

-- The three Quince shops (quince.ma, "Nos adresses")
insert into public.branches (id, organization_id, code, name, address_line, city, postal_code, phone, opening_hours)
select b.id::uuid, '00000000-0000-4000-8000-000000000001', b.code, b.name, b.address, b.city, b.postal, b.phone,
       jsonb_build_object('mon', h, 'tue', h, 'wed', h, 'thu', h, 'fri', h, 'sat', h, 'sun', h)
from (values
  ('00000000-0000-4000-8000-0000000000b1', 'CASA-OVILLAGE',   'Quince O''Village', 'O''Village, Avenue Abou Bakr El Kadiri, Sidi Maârouf', 'Casablanca', '20450', '+212666667102', '10:00', '22:00'),
  ('00000000-0000-4000-8000-0000000000b2', 'RABAT-HAYRIAD',   'Quince Hay Riad',   'Avenue Mehdi Ben Barka, Carrefour Market, Hay Riad',   'Rabat',      null,    '+212666667102', '07:00', '23:00'),
  ('00000000-0000-4000-8000-0000000000b3', 'AGADIR-SELAPARK', 'Quince Sela Park',  'Centre commercial Sela Park',                          'Agadir',     null,    null,            '08:00', '22:00')
) as b(id, code, name, address, city, postal, phone, opens, closes),
lateral (select jsonb_build_array(jsonb_build_array(b.opens, b.closes)) as h) hours
on conflict (id) do nothing;

-- The reward: a Quince chocolate bar (180 g) after five purchases
insert into public.rewards (organization_id, name_i18n, description_i18n, type, points_cost, value, sort_order) values
  ('00000000-0000-4000-8000-000000000001',
   '{"fr":"Une tablette Quince offerte","ar":"لوح شوكولاتة كوينس مجاني","en":"A free Quince chocolate bar"}',
   '{"fr":"Une tablette de 180 g au choix : Pistachio, Franui, Cannelle ou Amlou.","ar":"لوح 180 غ من اختيارك: بيستاشيو، فرانوي، قرفة أو أملو.","en":"A 180 g bar of your choice: Pistachio, Franui, Cannelle or Amlou."}',
   'free_item', 5, null, 1);

-- The offer as shown in the app
insert into public.promotions (organization_id, name, title_i18n, description_i18n, type, show_in_app, starts_at)
values ('00000000-0000-4000-8000-000000000001', 'Carte fidélité',
        '{"fr":"Cinq achats, un chocolat offert","ar":"خمس مشتريات، شوكولاتة مجانية","en":"Five purchases, a free chocolate"}',
        '{"fr":"Un tampon par achat. Après le cinquième, une tablette Quince vous est offerte.","ar":"طابع مع كل شراء. بعد الخامس، نهديك لوح شوكولاتة كوينس.","en":"One stamp per purchase. After the fifth, a Quince chocolate bar is on us."}',
        'banner', true, now() - interval '1 day');
