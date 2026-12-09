-- =====================================================================
-- Wunschkiste – Ergänzung 002: Einladungslinks erzeugen
-- Im Supabase SQL Editor einmal ausführen (nach schema.sql und seed.sql).
--
-- Damit ihr einen Link später erneut per WhatsApp teilen könnt, ohne ihn
-- neu zu erzeugen, wird er zusätzlich im Klartext gespeichert. Lesen
-- können ihn nur Admins (Row Level Security). Geprüft wird beim Öffnen
-- weiterhin über den Hash.
-- =====================================================================

alter table gifters add column if not exists token_plain text;

-- Neue Person einladen: erzeugt den Link-Schlüssel und gibt ihn zurück
create or replace function admin_create_gifter(p_family uuid, p_name text, p_role text default null)
returns text
language plpgsql security definer set search_path = public, extensions
as $$
declare tok text := encode(gen_random_bytes(16), 'hex');
begin
  if not is_family_admin(p_family) then
    raise exception 'Keine Berechtigung';
  end if;
  insert into gifters (family_id, name, role_label, token_hash, token_plain)
  values (p_family, p_name, nullif(p_role, ''), encode(digest(tok, 'sha256'), 'hex'), tok);
  return tok;
end;
$$;

-- Neuen Link erzeugen: der alte wird sofort ungültig, Geräteliste wird geleert
create or replace function admin_new_link(p_gifter uuid)
returns text
language plpgsql security definer set search_path = public, extensions
as $$
declare tok text := encode(gen_random_bytes(16), 'hex'); fam uuid;
begin
  select family_id into fam from gifters where id = p_gifter;
  if fam is null or not is_family_admin(fam) then
    raise exception 'Keine Berechtigung';
  end if;
  update gifters
     set token_hash = encode(digest(tok, 'sha256'), 'hex'),
         token_plain = tok,
         status = 'eingeladen'
   where id = p_gifter;
  delete from gifter_devices where gifter_id = p_gifter;
  return tok;
end;
$$;

revoke all on function admin_create_gifter(uuid, text, text) from public, anon;
revoke all on function admin_new_link(uuid) from public, anon;
grant execute on function admin_create_gifter(uuid, text, text) to authenticated;
grant execute on function admin_new_link(uuid) to authenticated;

-- Admin-Funktion zur Ideenbewertung ebenfalls nur für Angemeldete
revoke all on function admin_rate_idea(uuid, idea_rating, text) from public, anon;
grant execute on function admin_rate_idea(uuid, idea_rating, text) to authenticated;
