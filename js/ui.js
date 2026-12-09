import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js?v=202612091900';

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY);

// Text sicher in HTML einsetzen
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Nur echte Web-Adressen als Link oder Bild zulassen
export const safeUrl = (u) => {
  let t = String(u || '').trim();
  // "www.shop.de/…" ohne https:// ergänzen
  if (t && !/^[a-z][a-z0-9+.-]*:/i.test(t) && /^[\w-]+(\.[\w-]+)+([/?#].*)?$/.test(t)) t = 'https://' + t;
  try {
    const url = new URL(t);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '';
  } catch { return ''; }
};

// Lade-Hinweis: erscheint nur, wenn das Laden spürbar dauert
let ladeTimer;
export function ladeStart() {
  clearTimeout(ladeTimer);
  ladeTimer = setTimeout(() => {
    document.body.classList.add('laedt');
    document.getElementById('app').setAttribute('aria-busy', 'true');
  }, 150);
}
function ladeEnde() {
  clearTimeout(ladeTimer);
  document.body.classList.remove('laedt');
  document.getElementById('app').removeAttribute('aria-busy');
}

export function render(html) {
  ladeEnde();
  document.getElementById('app').innerHTML = html;
  window.scrollTo(0, 0);
}

let toastTimer;
// aktion: { text, fn } – z. B. "Rückgängig"
export function toast(msg, fehler = false, aktion = null) {
  const t = document.getElementById('toast');
  t.innerHTML = '';
  const span = document.createElement('span');
  span.textContent = msg;
  t.appendChild(span);
  if (aktion) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'toast-aktion';
    b.textContent = aktion.text;
    b.onclick = () => { t.classList.remove('zeigen'); aktion.fn(); };
    t.appendChild(b);
  }
  t.classList.toggle('fehler', fehler);
  t.classList.add('zeigen');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('zeigen'), aktion ? 6000 : 3200);
}

// Fehlerseite mit Weg nach vorn
export function fehlerSeite(e, startHref) {
  render(`
    <div class="karte stack" style="margin-top:32px">
      <h1>Das hat gerade nicht geklappt</h1>
      <p class="leise">Vielleicht ist die Internetverbindung kurz weg. Versuch es gleich noch einmal.</p>
      <p class="leise klein">${esc(fehlerText(e))}</p>
      <button class="knopf gross" type="button" id="nochmal">Nochmal versuchen</button>
      <a class="knopf zweit breit" href="${startHref}">Zur Startseite</a>
    </div>`);
  document.getElementById('nochmal').onclick = () => {
    ladeStart();
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  };
}

// Fehler im Formular direkt über dem Speichern-Knopf zeigen (bleibt stehen)
export function formFehler(form, msg) {
  let box = form.querySelector('.form-fehler');
  if (!msg) { if (box) box.remove(); return; }
  if (!box) {
    box = document.createElement('p');
    box.className = 'hinweis rot form-fehler';
    box.setAttribute('role', 'alert');
    const ziel = form.querySelector('button[type=submit]');
    form.insertBefore(box, ziel);
  }
  box.textContent = msg;
}

// Fehlertext aus Supabase lesbar machen
export const fehlerText = (e) => (e && (e.message || e.error_description)) || 'Das hat leider nicht geklappt.';

export const datumLang = (d) => new Date(d + 'T12:00:00').toLocaleDateString('de-DE',
  { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const datumKurz = (d) => new Date(d).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
export const zeitpunkt = (d) => {
  if (!d) return 'noch nie';
  const t = new Date(d), heute = new Date();
  const uhr = t.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  if (t.toDateString() === heute.toDateString()) return `heute, ${uhr}`;
  const gestern = new Date(heute); gestern.setDate(heute.getDate() - 1);
  if (t.toDateString() === gestern.toDateString()) return `gestern, ${uhr}`;
  return datumKurz(d);
};

export const STUFEN = {
  genau: 'Genau dieses',
  aehnlich: 'So etwas in der Art',
  inspiration: 'Nur Inspiration',
};
export const STUFEN_ERKLAERT = {
  genau: 'Bitte genau dieses Produkt.',
  aehnlich: 'So etwas in der Art – der Link ist ein Beispiel.',
  inspiration: 'Nur eine Richtung oder ein Thema, frei auszuwählen.',
};
export const BEWERTUNG = {
  gut: 'Gute Idee',
  vielleicht: 'Vielleicht',
  hat_schon: 'Hat er schon',
  gefaellt_nicht: 'Gefällt ihm nicht',
};
export const EVENT_TYPEN = {
  geburtstag: 'Geburtstag',
  einschulung: 'Einschulung',
  weihnachten: 'Weihnachten',
  ostern: 'Ostern',
  sonstiges: 'Sonstiges',
};

// Symbole (dekorativ, daher aria-hidden)
export const icon = {
  geschenk: (s = 24, c = 'currentColor') => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="9" width="18" height="12" rx="2"/><path d="M2 9h20V6.5A1.5 1.5 0 0 0 20.5 5h-17A1.5 1.5 0 0 0 2 6.5z"/><path d="M12 5v16"/><path d="M12 5c-1.5-3-5-3-5-1s3 1 5 1c2 0 5 1 5-1s-3.5-2-5 1z"/></svg>`,
  zurueck: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>`,
  herz: `<svg width="18" height="18" viewBox="0 0 24 24" fill="#F0B43C" stroke="#7A5300" stroke-width="1.5" style="flex:none;margin-top:2px" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.5-9.2C1.2 8.6 3.3 5 6.8 5c2 0 3.6 1.2 5.2 3 1.6-1.8 3.2-3 5.2-3 3.5 0 5.6 3.6 4.3 6.8C19.5 16.4 12 21 12 21z"/></svg>`,
  schloss: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>`,
  extern: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>`,
  bild: `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#4D5663" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16l-5-5-8 8"/></svg>`,
};

// Standardmotiv je Event-Typ
const MOTIVE = {
  geburtstag: ['#FBEBC8', '<path d="M5 21h14v-8H5z" fill="#fff"/><path d="M5 13c2 2 4 2 7 0s5-2 7 0"/><path d="M12 13V8"/><path d="M12 4c-1 1.5-1 2.5 0 3.5 1-1 1-2 0-3.5z" fill="#F0B43C"/>'],
  einschulung: ['#DDEBE3', '<path d="M7 7l5 15 5-15z" fill="#fff"/><path d="M7 7c1-3 9-3 10 0"/><path d="M10 3l2 2 2-2"/><path d="M8.5 12h7M10 17h4"/>'],
  weihnachten: ['#DDEBE3', '<path d="M12 3l5 7h-3l4 6h-4l3 4H7l3-4H6l4-6H7z" fill="#fff"/><path d="M12 20v2"/>'],
  ostern: ['#FBEBC8', '<path d="M12 2.5c-3.6 0-6.5 6-6.5 11a6.5 6.5 0 0 0 13 0c0-5-2.9-11-6.5-11z" fill="#fff"/><path d="M5.9 11.5l2 1.5 2-1.5 2 1.5 2-1.5 2 1.5 2.2-1.5" stroke="#F0B43C"/><path d="M6 15.5h12" stroke="#1F5E45"/>'],
  sonstiges: ['#DDE5F1', '<rect x="3" y="9" width="18" height="12" rx="2" fill="#fff"/><path d="M2 9h20V6.5A1.5 1.5 0 0 0 20.5 5h-17A1.5 1.5 0 0 0 2 6.5zM12 5v16"/>'],
};
export function eventBild(ev, gross = false) {
  const url = safeUrl(ev.image_path);
  const [bg, form] = MOTIVE[ev.type] || MOTIVE.sonstiges;
  const inhalt = url
    ? `<img src="${esc(url)}" alt="" loading="lazy" onerror="this.remove()">`
    : `<svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#1C3B6B" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${form}</svg>`;
  return `<div class="event-bild${gross ? ' gross' : ''}" style="background:${bg}">${inhalt}</div>`;
}

export function wunschBild(w, gross = false) {
  const url = safeUrl(w.image_path);
  const inhalt = url ? `<img src="${esc(url)}" alt="" loading="lazy" onerror="this.replaceWith(document.createRange().createContextualFragment(this.dataset.f))" data-f="${esc(icon.bild)}">` : icon.bild;
  return `<div class="${gross ? 'detail-bild' : 'wunsch-bild'}">${inhalt}</div>`;
}

export const kindIndex = (kinder, id) => Math.max(0, kinder.findIndex((k) => k.id === id)) % 2;
