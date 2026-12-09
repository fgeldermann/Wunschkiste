// Wunschkiste – Link-Vorschau (Supabase Edge Function)
// Liest von einer Shop-Seite Titel, Bild und Preis aus.
// Nur für angemeldete Admins: "Verify JWT" bleibt eingeschaltet.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const antwort = (daten: unknown, status = 200) =>
  new Response(JSON.stringify(daten), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

// Keine Abrufe ins interne Netz
function erlaubt(u: URL): boolean {
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
  const h = u.hostname.toLowerCase();
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal') || h.startsWith('[')) return false;
  if (/^(127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h)) return false;
  return true;
}

function entities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, x) => String.fromCodePoint(parseInt(x, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .trim();
}

export function auswerten(html: string, basis: string) {
  const meta = (namen: string[]): string | null => {
    for (const n of namen) {
      const tag = html.match(new RegExp(`<meta[^>]+(?:property|name|itemprop)\\s*=\\s*["']${n}["'][^>]*>`, 'i'));
      if (tag) {
        const c = tag[0].match(/content\s*=\s*"([^"]*)"/i) || tag[0].match(/content\s*=\s*'([^']*)'/i);
        if (c && c[1].trim()) return entities(c[1]);
      }
    }
    return null;
  };

  // Strukturierte Produktdaten (JSON-LD), falls vorhanden
  let ldTitel: string | null = null, ldBild: string | null = null, ldPreis: string | null = null, ldWaehrung: string | null = null;
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const daten = JSON.parse(m[1].trim());
      const liste = ([] as any[]).concat(daten, daten?.['@graph'] || []);
      const produkt = liste.find((x) => x && (x['@type'] === 'Product' || (Array.isArray(x['@type']) && x['@type'].includes('Product'))));
      if (produkt) {
        ldTitel = ldTitel || produkt.name || null;
        const bild = Array.isArray(produkt.image) ? produkt.image[0] : produkt.image;
        ldBild = ldBild || (typeof bild === 'string' ? bild : bild?.url) || null;
        const angebot = Array.isArray(produkt.offers) ? produkt.offers[0] : produkt.offers;
        if (angebot) {
          ldPreis = ldPreis || String(angebot.price ?? angebot.lowPrice ?? '') || null;
          ldWaehrung = ldWaehrung || angebot.priceCurrency || null;
        }
      }
    } catch { /* ungültiges JSON-LD ignorieren */ }
  }

  const titelTag = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const titel = meta(['og:title', 'twitter:title']) || ldTitel || (titelTag ? entities(titelTag[1]) : null);
  // Shops ohne Vorschau-Angaben (z. B. Amazon): Produktbild direkt aus der Seite
  const erstes = (muster: RegExp[]): string | null => {
    for (const m of muster) { const t = html.match(m); if (t && t[1]) return entities(t[1].replace(/\\u002F/g, '/').replace(/\\\//g, '/')); }
    return null;
  };
  const seitenBild = erstes([
    /data-old-hires\s*=\s*"(https?:[^"]+)"/i,
    /<img[^>]+id\s*=\s*"landingImage"[^>]+src\s*=\s*"(https?:[^"]+)"/i,
    /<img[^>]+src\s*=\s*"(https?:[^"]+)"[^>]+id\s*=\s*"landingImage"/i,
    /"hiRes"\s*:\s*"(https?:[^"]+)"/i,
    /"large"\s*:\s*"(https?:[^"]+)"/i,
    /<link[^>]+rel\s*=\s*"image_src"[^>]+href\s*=\s*"([^"]+)"/i,
  ]);
  let bild = meta(['og:image:secure_url', 'og:image', 'twitter:image', 'twitter:image:src']) || ldBild || seitenBild;
  if (bild) { try { bild = new URL(bild, basis).href; } catch { bild = null; } }
  const preis = meta(['product:price:amount', 'og:price:amount']) || ldPreis;
  const waehrung = meta(['product:price:currency', 'og:price:currency']) || ldWaehrung;

  // Titel aufräumen: Shop-Zusätze weg, auf handliche Länge kürzen
  let sauber = titel ? titel.replace(/\s+/g, ' ').trim() : null;
  if (sauber) {
    sauber = sauber.replace(/\s*[:|–-]\s*Amazon\.[a-z.]+.*$/i, '').replace(/^Amazon\.[a-z.]+\s*:\s*/i, '');
    if (sauber.length > 90) {
      const kurz = sauber.slice(0, 90);
      sauber = kurz.slice(0, Math.max(kurz.lastIndexOf(' '), 40)).replace(/[\s,:;–-]+$/, '') + ' …';
    }
  }
  return {
    titel: sauber || null,
    bild: bild && /^https?:\/\//.test(bild) ? bild : null,
    preis: preis && /^\d+([.,]\d+)?$/.test(preis.trim()) ? preis.trim().replace(',', '.') : null,
    waehrung: waehrung || null,
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const { url } = await req.json();
    const ziel = new URL(String(url));
    if (!erlaubt(ziel)) return antwort({ fehler: 'Adresse nicht erlaubt' }, 400);

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    const res = await fetch(ziel, {
      signal: ctrl.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml',
        'Accept-Language': 'de-DE,de;q=0.9',
      },
    });
    clearTimeout(timer);
    if (!erlaubt(new URL(res.url))) return antwort({ fehler: 'Adresse nicht erlaubt' }, 400);
    if (!res.ok || !res.body) return antwort({ fehler: `Seite antwortet mit ${res.status}` }, 502);

    // Höchstens 3 MB lesen
    const leser = res.body.getReader();
    const dec = new TextDecoder();
    let html = '', groesse = 0;
    while (true) {
      const { done, value } = await leser.read();
      if (done) break;
      groesse += value.length;
      html += dec.decode(value, { stream: true });
      if (groesse > 3_000_000) break;
    }
    leser.cancel().catch(() => {});

    return antwort(auswerten(html, res.url));
  } catch (e) {
    return antwort({ fehler: e instanceof Error ? e.message : 'Fehler' }, 500);
  }
});
