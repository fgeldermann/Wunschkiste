-- =====================================================================
-- Wunschkiste – Datenmodell für Supabase (MVP)
-- Stand: 9. Dezember 2026
--
-- Ausführen: Supabase-Dashboard → SQL Editor → diese Datei einfügen → Run.
-- Das Skript ist für eine leere Datenbank gedacht.
--
-- Sicherheitskonzept:
--   * Admins (Florian, Anna) melden sich über Supabase Auth an und dürfen
--     alles in ihrer Familie (Row Level Security, siehe unten).
--   * Schenkende haben KEIN Supabase-Konto. Sie kommen nur über
--     Funktionen (RPC) mit ihrem geheimen Link-Token an Daten heran.
--     Direkter Tabellenzugriff ist für sie gesperrt.
--   * Gespeichert wird nur ein Hash des Tokens, nie das Token selbst.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Aufzählungen
-- ---------------------------------------------------------------------
create type event_type    as enum ('geburtstag', 'einschulung', 'weihnachten', 'ostern', 'sonstiges');
create type wish_level    as enum ('genau', 'aehnlich', 'inspiration');   -- Genau dieses / So etwas in der Art / Nur Inspiration
create type gifter_status as enum ('eingeladen', 'aktiv', 'gesperrt');
create type idea_rating   as enum ('gut', 'vielleicht', 'hat_schon', 'gefaellt_nicht');

-- ---------------------------------------------------------------------
-- Familie und Admins
-- ---------------------------------------------------------------------
create table families (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  created_at timestamptz not null default now()
);

-- Verknüpft ein Supabase-Auth-Konto mit einer Familie (= Admin-Recht)
create table family_admins (
  family_id    uuid not null references families(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  display_name text not null,
  primary key (family_id, user_id)
);

create table children (
  id         uuid primary key default gen_random_uuid(),
  family_id  uuid not null references families(id) on delete cascade,
  first_name text not null,                 -- nur Vorname, keine Nachnamen
  sort_order int  not null default 0
);

-- ---------------------------------------------------------------------
-- Events
-- ---------------------------------------------------------------------
create table events (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null references families(id) on delete cascade,
  title       text not null,
  event_date  date not null,
  type        event_type not null default 'sonstiges',
  description text,
  image_path  text,                         -- Pfad im privaten Storage-Bucket; leer = Standardmotiv je Typ
  created_at  timestamptz not null default now()
);

create table event_children (
  event_id uuid not null references events(id)   on delete cascade,
  child_id uuid not null references children(id) on delete cascade,
  primary key (event_id, child_id)
);

-- ---------------------------------------------------------------------
-- Schenkende und ihre Geräte (für das Kontrollzentrum)
-- ---------------------------------------------------------------------
create table gifters (
  id           uuid primary key default gen_random_uuid(),
  family_id    uuid not null references families(id) on delete cascade,
  name         text not null,               -- z. B. "Oma Hildegard"
  role_label   text,                        -- z. B. "Oma väterlicherseits"
  token_hash   text not null unique,        -- sha256 des Link-Tokens
  status       gifter_status not null default 'eingeladen',
  last_seen_at timestamptz,
  created_at   timestamptz not null default now()
);

create table gifter_devices (
  id          uuid primary key default gen_random_uuid(),
  gifter_id   uuid not null references gifters(id) on delete cascade,
  device_hash text not null,                -- Hash einer zufälligen Geräte-ID aus dem Browser
  first_seen  timestamptz not null default now(),
  last_seen   timestamptz not null default now(),
  unique (gifter_id, device_hash)
);

-- ---------------------------------------------------------------------
-- Wünsche (Wunschpool pro Kind)
-- Status ergibt sich aus den Feldern:
--   offen      = event_id ist leer
--   im Event   = event_id gesetzt, keine aktive Reservierung
--   reserviert = aktive Reservierung vorhanden
--   verschenkt = gifted_at gesetzt (Archiv)
-- ---------------------------------------------------------------------
create table wishes (
  id              uuid primary key default gen_random_uuid(),
  family_id       uuid not null references families(id) on delete cascade,
  child_id        uuid not null references children(id) on delete cascade,
  event_id        uuid references events(id) on delete set null,   -- höchstens ein aktives Event
  title           text not null,
  url             text,
  image_path      text,                     -- gespeicherte Bildkopie
  level           wish_level not null default 'genau',
  note            text,                     -- Größe, Farbe, "nicht von Marke X"
  price_range     text,                     -- nur Richtwert, z. B. "ca. 50 €"
  is_heart        boolean not null default false,
  multi_reserve   boolean not null default false,   -- Release 2
  gifted_at       timestamptz,
  gifted_event_id uuid references events(id) on delete set null,
  created_at      timestamptz not null default now()
);
create index wishes_event_idx on wishes(event_id);
create index wishes_child_idx on wishes(child_id);

-- ---------------------------------------------------------------------
-- Reservierungen (gelöste bleiben als Verlauf erhalten)
-- ---------------------------------------------------------------------
create table reservations (
  id          uuid primary key default gen_random_uuid(),
  wish_id     uuid not null references wishes(id)  on delete cascade,
  gifter_id   uuid not null references gifters(id) on delete cascade,
  note        text,                         -- Pflicht bei mehrfach reservierbaren Wünschen (Release 2)
  created_at  timestamptz not null default now(),
  released_at timestamptz,
  released_by text                          -- 'gifter' oder 'admin'
);
-- MVP: pro Wunsch nur eine aktive Reservierung.
-- (Für Release 2 mit mehrfach reservierbaren Wünschen wird dieser Index angepasst.)
create unique index reservations_one_active_per_wish
  on reservations(wish_id) where released_at is null;

-- ---------------------------------------------------------------------
-- Ideen der Schenkenden
-- ---------------------------------------------------------------------
create table ideas (
  id             uuid primary key default gen_random_uuid(),
  family_id      uuid not null references families(id) on delete cascade,
  gifter_id      uuid not null references gifters(id)  on delete cascade,
  child_id       uuid not null references children(id) on delete cascade,
  event_id       uuid references events(id) on delete set null,
  title          text not null,
  url            text,
  image_path     text,
  note           text,
  wants_to_give  boolean not null default true,     -- "Ich möchte das selbst schenken"
  rating         idea_rating,                       -- leer = noch nicht bewertet
  admin_comment  text,
  rated_at       timestamptz,
  wish_id        uuid references wishes(id) on delete set null,   -- gesetzt, wenn übernommen
  created_at     timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Zugriffsrechte für die Supabase-Schnittstelle
-- Angemeldete Admins dürfen die Tabellen grundsätzlich ansprechen;
-- was sie wirklich sehen und ändern dürfen, regelt die Row Level Security.
-- Nicht angemeldete Besucher (anon) bekommen keinen Tabellenzugriff.
-- ---------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke all on all tables in schema public from anon;

-- ---------------------------------------------------------------------
-- Hilfsfunktion: Ist der angemeldete Nutzer Admin dieser Familie?
-- ---------------------------------------------------------------------
create or replace function is_family_admin(fid uuid)
returns boolean
language sql stable security definer set search_path = public, extensions
as $$
  select exists (
    select 1 from family_admins
    where family_id = fid and user_id = auth.uid()
  );
$$;

-- ---------------------------------------------------------------------
-- Row Level Security: alles gesperrt, außer für Admins der Familie
-- ---------------------------------------------------------------------
alter table families       enable row level security;
alter table family_admins  enable row level security;
alter table children       enable row level security;
alter table events         enable row level security;
alter table event_children enable row level security;
alter table gifters        enable row level security;
alter table gifter_devices enable row level security;
alter table wishes         enable row level security;
alter table reservations   enable row level security;
alter table ideas          enable row level security;

create policy admin_all on families       for all using (is_family_admin(id))        with check (is_family_admin(id));
create policy admin_read on family_admins for select using (is_family_admin(family_id));
create policy admin_all on children       for all using (is_family_admin(family_id)) with check (is_family_admin(family_id));
create policy admin_all on events         for all using (is_family_admin(family_id)) with check (is_family_admin(family_id));
create policy admin_all on event_children for all
  using      (is_family_admin((select family_id from events e where e.id = event_id)))
  with check (is_family_admin((select family_id from events e where e.id = event_id)));
create policy admin_all on gifters        for all using (is_family_admin(family_id)) with check (is_family_admin(family_id));
create policy admin_all on gifter_devices for all
  using      (is_family_admin((select family_id from gifters g where g.id = gifter_id)))
  with check (is_family_admin((select family_id from gifters g where g.id = gifter_id)));
create policy admin_all on wishes         for all using (is_family_admin(family_id)) with check (is_family_admin(family_id));
create policy admin_all on reservations   for all
  using      (is_family_admin((select family_id from wishes w where w.id = wish_id)))
  with check (is_family_admin((select family_id from wishes w where w.id = wish_id)));
create policy admin_all on ideas          for all using (is_family_admin(family_id)) with check (is_family_admin(family_id));

-- ---------------------------------------------------------------------
-- Schenkende: Zugriff nur über diese Funktionen mit ihrem Link-Token
-- ---------------------------------------------------------------------

-- Token prüfen, Gerät und "zuletzt gesehen" erfassen; liefert die Person
create or replace function gifter_login(p_token text, p_device text)
returns table (gifter_id uuid, family_id uuid, name text)
language plpgsql security definer set search_path = public, extensions
as $$
#variable_conflict use_column
declare g gifters;
begin
  select * into g from gifters
  where token_hash = encode(digest(p_token, 'sha256'), 'hex');

  if g.id is null or g.status = 'gesperrt' then
    raise exception 'Link ungültig oder gesperrt';
  end if;

  update gifters
     set last_seen_at = now(),
         status = case when status = 'eingeladen' then 'aktiv'::gifter_status else status end
   where id = g.id;

  insert into gifter_devices (gifter_id, device_hash)
  values (g.id, encode(digest(p_device, 'sha256'), 'hex'))
  on conflict (gifter_id, device_hash) do update set last_seen = now();

  return query select g.id, g.family_id, g.name;
end;
$$;

-- Interne Hilfe: Token → Person (oder Fehler)
create or replace function gifter_from_token(p_token text)
returns gifters
language plpgsql stable security definer set search_path = public, extensions
as $$
declare g gifters;
begin
  select * into g from gifters
  where token_hash = encode(digest(p_token, 'sha256'), 'hex') and status <> 'gesperrt';
  if g.id is null then raise exception 'Link ungültig oder gesperrt'; end if;
  return g;
end;
$$;

-- Alle kommenden Events der Familie mit ihren Wünschen und Reservierungen
create or replace function gifter_events(p_token text)
returns jsonb
language plpgsql stable security definer set search_path = public, extensions
as $$
declare g gifters := gifter_from_token(p_token);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', e.id, 'title', e.title, 'date', e.event_date, 'type', e.type,
      'description', e.description, 'image_path', e.image_path,
      'children', (select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.first_name) order by c.sort_order)
                   from event_children ec join children c on c.id = ec.child_id where ec.event_id = e.id),
      'wishes', (select jsonb_agg(jsonb_build_object(
                   'id', w.id, 'child_id', w.child_id, 'title', w.title, 'url', w.url,
                   'image_path', w.image_path, 'level', w.level, 'note', w.note,
                   'price_range', w.price_range, 'is_heart', w.is_heart,
                   'reserved_by', gr.name, 'reserved_by_me', (r.gifter_id = g.id))
                   order by w.is_heart desc, w.created_at)
                 from wishes w
                 left join reservations r on r.wish_id = w.id and r.released_at is null
                 left join gifters gr on gr.id = r.gifter_id
                 where w.event_id = e.id and w.gifted_at is null)
    ) order by e.event_date)
    from events e
    where e.family_id = g.family_id and e.event_date >= current_date
  ), '[]'::jsonb);
end;
$$;

-- Wunsch reservieren
create or replace function gifter_reserve(p_token text, p_wish uuid)
returns void
language plpgsql security definer set search_path = public, extensions
as $$
declare g gifters := gifter_from_token(p_token);
begin
  if not exists (select 1 from wishes
                 where id = p_wish and family_id = g.family_id
                   and event_id is not null and gifted_at is null) then
    raise exception 'Wunsch nicht verfügbar';
  end if;
  insert into reservations (wish_id, gifter_id) values (p_wish, g.id);
exception
  when unique_violation then
    raise exception 'Dieser Wunsch ist schon vergeben';
end;
$$;

-- Eigene Reservierung lösen
create or replace function gifter_release(p_token text, p_wish uuid)
returns void
language plpgsql security definer set search_path = public, extensions
as $$
declare g gifters := gifter_from_token(p_token);
begin
  update reservations
     set released_at = now(), released_by = 'gifter'
   where wish_id = p_wish and gifter_id = g.id and released_at is null;
end;
$$;

-- Idee einreichen
create or replace function gifter_submit_idea(
  p_token text, p_child uuid, p_event uuid, p_title text,
  p_url text default null, p_note text default null, p_wants_to_give boolean default true)
returns uuid
language plpgsql security definer set search_path = public, extensions
as $$
declare g gifters := gifter_from_token(p_token); new_id uuid;
begin
  if not exists (select 1 from children where id = p_child and family_id = g.family_id) then
    raise exception 'Kind nicht gefunden';
  end if;
  insert into ideas (family_id, gifter_id, child_id, event_id, title, url, note, wants_to_give)
  values (g.family_id, g.id, p_child, p_event, p_title, p_url, p_note, p_wants_to_give)
  returning id into new_id;
  return new_id;
end;
$$;

-- Eigene Ideen mit Bewertung (andere Schenkende sehen sie nicht)
create or replace function gifter_my_ideas(p_token text)
returns jsonb
language plpgsql stable security definer set search_path = public, extensions
as $$
declare g gifters := gifter_from_token(p_token);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', i.id, 'title', i.title, 'rating', i.rating,
      'admin_comment', i.admin_comment, 'accepted', i.wish_id is not null)
      order by i.created_at desc)
    from ideas i where i.gifter_id = g.id
  ), '[]'::jsonb);
end;
$$;

-- Nur diese Funktionen sind für nicht angemeldete Besucher aufrufbar
revoke all on function gifter_from_token(text) from public, anon, authenticated;
grant execute on function gifter_login(text, text)            to anon, authenticated;
grant execute on function gifter_events(text)                 to anon, authenticated;
grant execute on function gifter_reserve(text, uuid)          to anon, authenticated;
grant execute on function gifter_release(text, uuid)          to anon, authenticated;
grant execute on function gifter_submit_idea(text, uuid, uuid, text, text, text, boolean) to anon, authenticated;
grant execute on function gifter_my_ideas(text)               to anon, authenticated;

-- ---------------------------------------------------------------------
-- Admin-Funktion: Idee bewerten (bei "gut" wird sie zum Wunsch)
-- ---------------------------------------------------------------------
create or replace function admin_rate_idea(p_idea uuid, p_rating idea_rating, p_comment text default null)
returns void
language plpgsql security definer set search_path = public, extensions
as $$
declare i ideas; new_wish uuid;
begin
  select * into i from ideas where id = p_idea;
  if i.id is null or not is_family_admin(i.family_id) then
    raise exception 'Keine Berechtigung';
  end if;

  update ideas set rating = p_rating, admin_comment = p_comment, rated_at = now()
   where id = p_idea;

  if p_rating = 'gut' and i.wish_id is null then
    insert into wishes (family_id, child_id, event_id, title, url, image_path, level, note)
    values (i.family_id, i.child_id, i.event_id, i.title, i.url, i.image_path, 'genau', i.note)
    returning id into new_wish;

    update ideas set wish_id = new_wish where id = p_idea;

    if i.wants_to_give then
      insert into reservations (wish_id, gifter_id) values (new_wish, i.gifter_id);
    end if;
  end if;
end;
$$;
grant execute on function admin_rate_idea(uuid, idea_rating, text) to authenticated;

-- ---------------------------------------------------------------------
-- Kontrollzentrum: Personenübersicht für Admins
-- ---------------------------------------------------------------------
create or replace view gifter_overview with (security_invoker = true) as
select g.id, g.family_id, g.name, g.role_label, g.status, g.last_seen_at,
       (select count(*) from reservations r where r.gifter_id = g.id and r.released_at is null) as active_reservations,
       (select count(*) from ideas i where i.gifter_id = g.id and i.rating is null)             as open_ideas,
       (select count(*) from gifter_devices d where d.gifter_id = g.id)                        as device_count
from gifters g;
grant select on gifter_overview to authenticated;
revoke all on gifter_overview from anon;

-- ---------------------------------------------------------------------
-- Privater Speicher für Bilder (Event-Fotos, Wunsch-Bilder)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public) values ('bilder', 'bilder', false)
on conflict (id) do nothing;
