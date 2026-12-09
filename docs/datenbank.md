# Datenbank einrichten (Supabase)

Datenmodell für Supabase, passend zum Anforderungsdokument (MVP).

## Dateien

| Datei | Inhalt |
| --- | --- |
| `../supabase/schema.sql` | Tabellen, Sicherheitsregeln, Funktionen für Schenkende und Admins, privater Bilder-Speicher |
| `../supabase/seed.sql` | Startdaten: Familie, Noah und Jonah, Event Ostern 2027, Florian und Anna als Admins |
| `../supabase/migrations/002_einladungslinks.sql` | Ergänzung: Personen einladen und Links erzeugen (nach `schema.sql` und `seed.sql` ausführen) |

## Einrichten (ca. 15 Minuten)

1. Auf supabase.com kostenlos registrieren (am einfachsten „Continue with GitHub“ mit deinem Account) und ein neues Projekt anlegen. Name: `wunschkiste`, Region: Frankfurt (eu-central-1). Das Datenbank-Passwort sicher im Passwort-Manager ablegen.
2. **Authentication → Users → Add user:** Florian und Anna mit E-Mail und Passwort anlegen.
3. **SQL Editor → New query:** Inhalt von `schema.sql` einfügen, **Run**.
4. In `seed.sql` die beiden E-Mail-Adressen eintragen, dann ebenfalls im SQL Editor ausführen.
5. **Table Editor** öffnen: Unter `children` sollten Noah und Jonah stehen, unter `events` Ostern 2027, unter `family_admins` zwei Einträge.

## Anna später als Admin hinzufügen

Erst wenn die App fertig ist:

1. In Supabase unter **Authentication → Users → Add user** Anna anlegen (Häkchen bei „Auto Confirm User“).
2. Im **SQL Editor** ausführen, mit ihrer echten Adresse:

```sql
insert into family_admins (family_id, user_id, display_name)
select f.id, u.id, 'Anna'
from families f, auth.users u
where u.email = 'annas@adresse.de';
```

## Aufbau in Kürze

- **Wunschpool:** Jeder Wunsch gehört zu einem Kind. `event_id` leer heißt „offen“, gesetzt heißt „im Event“, eine aktive Reservierung heißt „reserviert“, `gifted_at` heißt „verschenkt“.
- **Reservierungen** werden beim Lösen nicht gelöscht, sondern bekommen `released_at`. So bleibt der Verlauf für das spätere Aktivitätsprotokoll erhalten. Pro Wunsch ist nur eine aktive Reservierung möglich.
- **Schenkende** haben kein Supabase-Konto. Die App ruft für sie nur die Funktionen `gifter_login`, `gifter_events`, `gifter_reserve`, `gifter_release`, `gifter_submit_idea` und `gifter_my_ideas` mit ihrem Link-Token auf. Geprüft wird über den Hash des Tokens. Zusätzlich liegt der Link im Klartext in `token_plain`, damit ihr ihn später erneut teilen könnt; lesen können ihn nur Admins.
- **Admins** dürfen über Row Level Security alles in ihrer Familie. `admin_rate_idea` bewertet eine Idee; bei „gut“ wird sie automatisch zum Wunsch und, falls gewünscht, für die einreichende Person reserviert.
- **Kontrollzentrum:** Die Ansicht `gifter_overview` liefert pro Person den Status, „zuletzt gesehen“, aktive Reservierungen, offene Ideen und die Anzahl Geräte.

## Getestet

Das Schema wurde auf einem lokalen PostgreSQL 16 mit nachgebildeten Supabase-Teilen durchgespielt: anmelden per Token, reservieren, doppelt reservieren (wird abgelehnt), lösen, Idee einreichen, Idee als Admin annehmen (wird Wunsch mit Reservierung), gesperrter bzw. falscher Link (wird abgelehnt).

## Noch nicht enthalten

- Neue Schenkende anlegen und Links erzeugen (kommt mit der Admin-Oberfläche)
- Link-Vorschau als Supabase-Funktion
- Release 2: Kommentare, Aktivitätsprotokoll, mehrfach reservierbare Wünsche
