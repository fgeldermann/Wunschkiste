-- =====================================================================
-- Wunschkiste – Ergänzung 003: Suchpfad für Verschlüsselungsfunktionen
-- In Supabase liegt pgcrypto (digest, gen_random_bytes) im Schema
-- "extensions". Die Funktionen müssen dort mitsuchen.
-- Im SQL Editor einmal ausführen.
-- =====================================================================
alter function gifter_login(text, text)                 set search_path = public, extensions;
alter function gifter_from_token(text)                  set search_path = public, extensions;
alter function admin_create_gifter(uuid, text, text)    set search_path = public, extensions;
alter function admin_new_link(uuid)                     set search_path = public, extensions;
