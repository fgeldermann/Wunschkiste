-- =====================================================================
-- Wunschkiste – Startdaten
-- Erst ausführen, nachdem schema.sql gelaufen ist UND Florian und Anna
-- sich in Supabase unter Authentication → Users als Nutzer angelegt haben.
-- Die beiden E-Mail-Adressen unten vorher eintragen.
-- =====================================================================

with fam as (
  insert into families (name) values ('Familie Geldermann') returning id
),
kids as (
  insert into children (family_id, first_name, sort_order)
  select id, k.name, k.ord from fam, (values ('Noah', 1), ('Jonah', 2)) as k(name, ord)
  returning id, family_id
),
ostern as (
  insert into events (family_id, title, event_date, type, description)
  select id, 'Ostern 2027', date '2027-03-28', 'ostern', null from fam
  returning id
),
ev_kids as (
  insert into event_children (event_id, child_id)
  select ostern.id, kids.id from ostern, kids
)
insert into family_admins (family_id, user_id, display_name)
select fam.id, u.id, a.display_name
from fam
join (values ('[E-MAIL FLORIAN]', 'Florian'), ('[E-MAIL ANNA]', 'Anna')) as a(email, display_name) on true
join auth.users u on u.email = a.email;
