# Wunschkiste

Web-App, mit der Florian und Anna die Geschenke für Noah und Jonah organisieren: Events anlegen, Wünsche sammeln, eingeladene Verwandte reservieren Geschenke und schlagen eigene Ideen vor.

- **Frontend:** Web-App (PWA), gehostet über GitHub Pages
- **Backend:** Supabase (Datenbank, Bilder, Admin-Login)

## Aufbau

| Ordner | Inhalt |
| --- | --- |
| `supabase/` | Datenmodell (`schema.sql`) und Startdaten (`seed.sql`) |
| `docs/` | Anleitungen, z. B. [Datenbank einrichten](docs/datenbank.md) |

Erster Einsatz: Ostern 2027.

## Stand

Erster lauffähiger Stand (MVP-Grundgerüst):

- **Admin** (`…/#/admin`): Anmeldung, Wünsche pro Kind anlegen und Events zuordnen, Events anlegen und abschließen, Personen einladen (Link per WhatsApp), Links erneuern oder sperren, Ideen bewerten
- **Schenkende** (persönlicher Link): Events und Wünsche ansehen, reservieren und lösen, eigene Ideen vorschlagen und die Bewertung sehen

Noch offen: Bilder hochladen statt Bild-Adresse, automatische Link-Vorschau, Release-2-Funktionen.

## Veröffentlichen mit GitHub Pages

Repository → **Settings → Pages** → Source „Deploy from a branch“ → Branch `main`, Ordner `/ (root)` → Save. Nach ein bis zwei Minuten ist die App erreichbar.
