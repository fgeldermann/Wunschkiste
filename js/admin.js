// Admin-Bereich für Florian und Anna
import {
  sb, esc, safeUrl, render, toast, fehlerText, fehlerSeite, formFehler, datumLang, datumKurz, zeitpunkt,
  STUFEN, BEWERTUNG, EVENT_TYPEN, icon, eventBild, wunschBild, kindIndex,
} from './ui.js?v=202612091900';

let fam = null;         // { family_id, display_name }
let kinder = [];
let gewaehltesKind = null;

// ---------- Anmeldung ----------
async function sicherAdmin() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) { login(); return false; }
  if (!fam) {
    const { data, error } = await sb.from('family_admins').select('family_id, display_name').limit(1);
    if (error || !data || !data.length) {
      render(`
        <div class="karte stack" style="margin-top:40px">
          <h1>Kein Admin-Zugang</h1>
          <p class="leise">Dieses Konto ist keiner Familie als Admin zugeordnet.</p>
          <button class="knopf zweit" id="abmelden">Abmelden</button>
        </div>`);
      document.getElementById('abmelden').onclick = abmelden;
      return false;
    }
    fam = data[0];
    const k = await sb.from('children').select('*').order('sort_order');
    kinder = k.data || [];
    gewaehltesKind = gewaehltesKind || kinder[0]?.id;
  }
  return true;
}

function login() {
  render(`
    <div class="kopf"><span class="marke">${icon.geschenk(28, '#1C3B6B')} Wunschkiste</span></div>
    <form class="karte" id="loginForm" style="margin-top:24px">
      <h1>Admin-Anmeldung</h1>
      <div class="feldgruppe">
        <label for="email">E-Mail</label>
        <input id="email" name="email" class="feld" type="email" autocomplete="username" required>
      </div>
      <div class="feldgruppe">
        <label for="pw">Passwort</label>
        <input id="pw" name="pw" class="feld" type="password" autocomplete="current-password" required>
      </div>
      <button class="knopf gross" type="submit">Anmelden</button>
    </form>`);
  document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const { error } = await sb.auth.signInWithPassword({ email: f.get('email'), password: f.get('pw') });
    if (error) return toast('E-Mail oder Passwort stimmt nicht.', true);
    if (location.hash === '#/admin/wuensche') route('wuensche');
    else location.hash = '#/admin/wuensche';
  });
}

async function abmelden() {
  await sb.auth.signOut();
  fam = null;
  location.hash = '#/admin';
}

async function offeneIdeen() {
  const { count } = await sb.from('ideas').select('id', { count: 'exact', head: true }).is('rating', null);
  return count || 0;
}

async function nav(aktiv) {
  const n = await offeneIdeen();
  const t = (id, text, extra = '') => `<a href="#/admin/${id}" class="${aktiv === id ? 'aktiv' : ''}" ${aktiv === id ? 'aria-current="page"' : ''}>${text}${extra}</a>`;
  return `
    <div class="kopf">
      <span class="marke">${icon.geschenk(28, '#1C3B6B')} Wunschkiste</span>
      <button class="knopf link klein" id="abmelden">Abmelden</button>
    </div>
    <nav class="tabs" aria-label="Admin-Bereiche">
      ${t('wuensche', 'Wünsche')}${t('events', 'Events')}${t('personen', 'Personen')}${t('ideen', 'Ideen', n ? ` <span class="zahl">${n}</span>` : '')}
    </nav>`;
}
const navEvents = () => { const b = document.getElementById('abmelden'); if (b) b.onclick = abmelden; };

// ---------- Router für den Admin-Bereich ----------
export async function route(teil, id) {
  if (!(await sicherAdmin())) return;
  try {
    if (teil === 'wunsch') return await wunschForm(id);
    if (teil === 'events') return await eventsListe();
    if (teil === 'event') return await eventForm(id);
    if (teil === 'personen') return await personen();
    if (teil === 'person') return await personNeu();
    if (teil === 'ideen') return await ideen();
    return await wuensche();
  } catch (e) {
    fehlerSeite(e, '#/admin/wuensche');
  }
}

// ---------- Wünsche ----------
async function ladeEvents() {
  const { data, error } = await sb.from('events').select('*, event_children(child_id)').order('event_date');
  if (error) throw error;
  return data || [];
}

const aktiveReservierung = (w) => (w.reservations || []).find((r) => !r.released_at);

async function wuensche() {
  const [evs, ws] = await Promise.all([
    ladeEvents(),
    sb.from('wishes').select('*, reservations(id, released_at, gifters(name))')
      .eq('child_id', gewaehltesKind).is('gifted_at', null)
      .order('is_heart', { ascending: false }).order('created_at'),
  ]);
  if (ws.error) throw ws.error;
  const evName = Object.fromEntries(evs.map((e) => [e.id, e.title]));

  const karte = (w) => {
    const r = aktiveReservierung(w);
    let status;
    if (r) status = `<span class="vergeben">${icon.schloss} ${esc(r.gifters?.name || 'reserviert')}</span>`;
    else if (w.event_id) status = '<span class="frei">Frei</span>';
    else status = '<span class="leise klein">Nur im Pool</span>';
    return `
      <a class="karte wunsch" href="#/admin/wunsch/${w.id}">
        ${wunschBild(w)}
        <div class="wunsch-text">
          <div class="wunsch-titel">${w.is_heart ? icon.herz : ''}<span>${esc(w.title)}</span></div>
          <div class="row"><span class="pill ${esc(w.level)}">${esc(STUFEN[w.level])}</span>${w.event_id ? `<span class="pill offen">${esc(evName[w.event_id] || 'Event')}</span>` : ''}</div>
          <div>${status}</div>
        </div>
      </a>`;
  };

  render(`
    ${await nav('wuensche')}
    ${kinder.length > 1 ? `<div class="tabs" role="group" aria-label="Kind auswählen">${kinder.map((k) => `<button type="button" aria-pressed="${k.id === gewaehltesKind}" class="${k.id === gewaehltesKind ? 'aktiv' : ''}" data-kind="${k.id}">${esc(k.first_name)}</button>`).join('')}</div>` : ''}
    <a class="knopf breit" href="#/admin/wunsch/neu">Neuer Wunsch</a>
    <div class="stack">${(ws.data || []).map(karte).join('') || '<div class="karte"><p>Noch keine Wünsche für dieses Kind.</p><p class="leise klein">Leg den ersten Wunsch an – am schnellsten, indem du einen Shop-Link einfügst.</p></div>'}</div>`);
  navEvents();
  document.querySelectorAll('[data-kind]').forEach((b) => b.addEventListener('click', () => {
    gewaehltesKind = b.dataset.kind;
    wuensche();
  }));
}

async function wunschForm(id) {
  const neu = !id || id === 'neu';
  const evs = (await ladeEvents()).filter((e) => e.event_date >= new Date().toISOString().slice(0, 10));
  let w = { child_id: gewaehltesKind, level: 'genau', is_heart: false };
  if (!neu) {
    const { data, error } = await sb.from('wishes').select('*, reservations(id, released_at, gifters(name))').eq('id', id).single();
    if (error) throw error;
    w = data;
  }
  const r = !neu && aktiveReservierung(w);

  render(`
    <a class="zurueck" href="#/admin/wuensche">${icon.zurueck} Wünsche</a>
    <h1>${neu ? 'Neuer Wunsch' : 'Wunsch bearbeiten'}</h1>
    ${r ? `<div class="hinweis gold row between"><span>Reserviert von ${esc(r.gifters?.name || '')}</span><button class="knopf klein zweit" id="resLoesen" type="button">Lösen</button></div>` : ''}
    <form class="karte" id="wForm">
      <div class="feldgruppe">
        <div class="titel" id="lblKind">Für wen?</div>
        <div class="wahlen" role="radiogroup" aria-labelledby="lblKind">
          ${kinder.map((k) => `<label class="wahl"><input type="radio" name="kind" value="${k.id}" ${k.id === w.child_id ? 'checked' : ''}>${esc(k.first_name)}</label>`).join('')}
        </div>
      </div>
      <div class="feldgruppe">
        <label for="titel">Was?</label>
        <input id="titel" name="titel" class="feld" required maxlength="120" value="${esc(w.title)}">
      </div>
      <div class="feldgruppe">
        <label for="url">Link zum Shop</label>
        <input id="url" name="url" class="feld" type="text" inputmode="url" autocomplete="off" placeholder="z. B. www.shop.de/…" value="${esc(w.url)}">
        <button class="knopf zweit klein" type="button" id="vorschau">Titel, Bild und Preis aus dem Link holen</button>
      </div>
      <div class="feldgruppe">
        <label for="bild">Bild-Adresse <span class="leise" style="font-weight:600">(optional)</span></label>
        <input id="bild" name="bild" class="feld" type="text" inputmode="url" autocomplete="off" placeholder="Rechtsklick aufs Produktbild › Bildadresse kopieren" value="${esc(w.image_path)}">
        <div id="bildVorschau">${safeUrl(w.image_path) ? wunschBild(w) : ''}</div>
      </div>
      <div class="feldgruppe">
        <div class="titel" id="lblStufe">Wie genau?</div>
        <div class="wahlen" role="radiogroup" aria-labelledby="lblStufe">
          ${Object.entries(STUFEN).map(([k, v]) => `<label class="wahl"><input type="radio" name="stufe" value="${k}" ${w.level === k ? 'checked' : ''}>${esc(v)}</label>`).join('')}
        </div>
      </div>
      <div class="feldgruppe">
        <label for="note">Hinweis für die Schenkenden</label>
        <textarea id="note" name="note" class="feld" maxlength="500" placeholder="z. B. Größe 116, gern in Blau">${esc(w.note)}</textarea>
      </div>
      <div class="feldgruppe">
        <label for="preis">Preisrahmen</label>
        <input id="preis" name="preis" class="feld" maxlength="40" placeholder="z. B. ca. 50 €" value="${esc(w.price_range)}">
      </div>
      <label class="haken"><input type="checkbox" name="herz" ${w.is_heart ? 'checked' : ''}> Herzenswunsch</label>
      <div class="feldgruppe">
        <label for="event">Für welches Event?</label>
        <select id="event" name="event" class="feld" ${r ? 'disabled' : ''}>
          <option value="">Nur im Wunschpool</option>
          ${evs.map((e) => `<option value="${e.id}" ${e.id === w.event_id ? 'selected' : ''}>${esc(e.title)}</option>`).join('')}
        </select>
        ${r ? '<p class="leise klein">Reservierte Wünsche lassen sich nicht verschieben.</p>' : ''}
      </div>
      <button class="knopf gross" type="submit">Speichern</button>
      ${neu ? '' : '<button class="knopf rot" type="button" id="loeschen">Wunsch löschen</button>'}
    </form>`);

  linkVorschauEinrichten(neu);

  document.getElementById('wForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const daten = {
      family_id: fam.family_id,
      child_id: f.get('kind'),
      title: String(f.get('titel')).trim(),
      url: safeUrl(f.get('url')) || null,
      image_path: safeUrl(f.get('bild')) || null,
      level: f.get('stufe'),
      note: String(f.get('note') || '').trim() || null,
      price_range: String(f.get('preis') || '').trim() || null,
      is_heart: f.get('herz') === 'on',
    };
    if (!r) daten.event_id = f.get('event') || null;
    const res = neu ? await sb.from('wishes').insert(daten) : await sb.from('wishes').update(daten).eq('id', id);
    if (res.error) return formFehler(e.target, `Speichern hat nicht geklappt: ${fehlerText(res.error)}`);
    gewaehltesKind = daten.child_id;
    toast('Gespeichert');
    location.hash = '#/admin/wuensche';
  });
  const del = document.getElementById('loeschen');
  if (del) del.onclick = async () => {
    if (!confirm('Diesen Wunsch endgültig löschen?')) return;
    const { error } = await sb.from('wishes').delete().eq('id', id);
    if (error) return toast(fehlerText(error), true);
    toast('Gelöscht');
    location.hash = '#/admin/wuensche';
  };
  const rl = document.getElementById('resLoesen');
  if (rl) rl.onclick = async () => {
    if (!confirm(`Reservierung von ${r.gifters?.name || 'dieser Person'} lösen?`)) return;
    const { error } = await sb.from('reservations').update({ released_at: new Date().toISOString(), released_by: 'admin' }).eq('id', r.id);
    if (error) return toast(fehlerText(error), true);
    toast('Reservierung gelöst');
    wunschForm(id);
  };
}


// Link-Vorschau: holt Titel, Bild und Preis über die Supabase-Funktion "link-vorschau"
function linkVorschauEinrichten(neu) {
  const url = document.getElementById('url');
  const titel = document.getElementById('titel');
  const bild = document.getElementById('bild');
  const preis = document.getElementById('preis');
  const knopf = document.getElementById('vorschau');
  const zeigeBild = () => {
    const u = safeUrl(bild.value);
    document.getElementById('bildVorschau').innerHTML = u ? wunschBild({ image_path: u }) : '';
  };
  bild.addEventListener('input', zeigeBild);

  const holen = async (still) => {
    const adresse = safeUrl(url.value);
    if (!adresse) { if (!still) toast('Bitte zuerst einen Link einfügen.', true); return; }
    knopf.disabled = true;
    knopf.textContent = 'Wird geladen …';
    const { data, error } = await sb.functions.invoke('link-vorschau', { body: { url: adresse } });
    knopf.disabled = false;
    knopf.textContent = 'Titel, Bild und Preis aus dem Link holen';
    if (error || !data || data.fehler || (!data.titel && !data.bild)) {
      if (!still) toast('Der Shop gibt keine Vorschau her – Bild bitte von Hand eintragen.', true);
      return;
    }
    if (data.titel && !titel.value.trim()) titel.value = data.titel;
    if (data.bild) { bild.value = data.bild; zeigeBild(); }
    if (data.preis && !preis.value.trim()) {
      const betrag = Number(data.preis).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      preis.value = `ca. ${betrag} ${data.waehrung === 'EUR' || !data.waehrung ? '€' : data.waehrung}`;
    }
    toast(data.bild ? 'Vorschau übernommen – bitte kurz prüfen'
      : 'Kein Bild gefunden – Bildadresse bitte von Hand eintragen.', !data.bild);
  };
  knopf.addEventListener('click', () => holen(false));
  // Bei neuen Wünschen automatisch nach dem Einfügen eines Links
  if (neu) url.addEventListener('change', () => { if (!bild.value.trim()) holen(true); });
}

// ---------- Events ----------
async function eventsListe() {
  const evs = await ladeEvents();
  const heute = new Date().toISOString().slice(0, 10);
  const karte = (e) => `
    <a class="karte" href="#/admin/event/${e.id}">
      ${eventBild(e)}
      <div class="row between"><h2>${esc(e.title)}</h2>${e.event_date < heute ? '<span class="pill hat_schon">vorbei</span>' : ''}</div>
      <p class="leise">${esc(datumLang(e.event_date))}</p>
      <div class="row">${e.event_children.map((ec) => { const k = kinder.find((x) => x.id === ec.child_id); return k ? `<span class="pill kind-${kindIndex(kinder, k.id)}">${esc(k.first_name)}</span>` : ''; }).join('')}</div>
    </a>`;
  render(`
    ${await nav('events')}
    <a class="knopf breit" href="#/admin/event/neu">Neues Event</a>
    <div class="stack">${evs.slice().reverse().map(karte).join('') || '<div class="karte"><p>Noch keine Events.</p><p class="leise klein">Leg ein Event an, z. B. einen Geburtstag, und ordne ihm Wünsche zu.</p></div>'}</div>`);
  navEvents();
}

async function eventForm(id) {
  const neu = !id || id === 'neu';
  let e = { type: 'geburtstag', event_children: kinder.map((k) => ({ child_id: k.id })) };
  if (!neu) {
    const { data, error } = await sb.from('events').select('*, event_children(child_id)').eq('id', id).single();
    if (error) throw error;
    e = data;
  }
  const kids = new Set(e.event_children.map((x) => x.child_id));
  const vorbei = !neu && e.event_date < new Date().toISOString().slice(0, 10);

  render(`
    <a class="zurueck" href="#/admin/events">${icon.zurueck} Events</a>
    <h1>${neu ? 'Neues Event' : 'Event bearbeiten'}</h1>
    ${vorbei ? `
      <div class="karte">
        <strong>Das Event ist vorbei.</strong>
        <p class="leise klein">Reservierte Wünsche als verschenkt ins Archiv legen, nicht reservierte zurück in den Wunschpool.</p>
        <button class="knopf" id="abschliessen" type="button">Event abschließen</button>
      </div>` : ''}
    <form class="karte" id="eForm">
      <div class="feldgruppe">
        <label for="titel">Titel</label>
        <input id="titel" name="titel" class="feld" required maxlength="80" placeholder="z. B. Noahs 6. Geburtstag" value="${esc(e.title)}">
      </div>
      <div class="feldgruppe">
        <label for="datum">Datum</label>
        <input id="datum" name="datum" class="feld" type="date" required value="${esc(e.event_date)}">
      </div>
      <div class="feldgruppe">
        <label for="typ">Art</label>
        <select id="typ" name="typ" class="feld">
          ${Object.entries(EVENT_TYPEN).map(([k, v]) => `<option value="${k}" ${e.type === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}
        </select>
      </div>
      <div class="feldgruppe">
        <div class="titel" id="lblKinder">Für wen?</div>
        ${kinder.map((k) => `<label class="haken"><input type="checkbox" name="kinder" value="${k.id}" aria-describedby="kinderFehler" ${kids.has(k.id) ? 'checked' : ''}> ${esc(k.first_name)}</label>`).join('')}
        <p class="feld-fehler" id="kinderFehler" aria-live="polite"></p>
      </div>
      <div class="feldgruppe">
        <label for="bild">Bild-Adresse <span class="leise" style="font-weight:600">(optional, sonst Standardmotiv)</span></label>
        <input id="bild" name="bild" class="feld" type="text" inputmode="url" autocomplete="off" placeholder="https://…" value="${esc(e.image_path)}">
      </div>
      <div class="feldgruppe">
        <label for="beschr">Beschreibung <span class="leise" style="font-weight:600">(optional)</span></label>
        <textarea id="beschr" name="beschr" class="feld" maxlength="300">${esc(e.description)}</textarea>
      </div>
      <button class="knopf gross" type="submit">Speichern</button>
      ${neu ? '' : '<button class="knopf rot" type="button" id="loeschen">Event löschen</button>'}
    </form>`);

  document.getElementById('eForm').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    const gewaehlt = f.getAll('kinder');
    const kf = document.getElementById('kinderFehler');
    if (!gewaehlt.length) { kf.textContent = 'Bitte mindestens ein Kind auswählen.'; return; }
    kf.textContent = '';
    const daten = {
      family_id: fam.family_id,
      title: String(f.get('titel')).trim(),
      event_date: f.get('datum'),
      type: f.get('typ'),
      image_path: safeUrl(f.get('bild')) || null,
      description: String(f.get('beschr') || '').trim() || null,
    };
    let eid = id;
    if (neu) {
      const res = await sb.from('events').insert(daten).select('id').single();
      if (res.error) return formFehler(ev.target, `Speichern hat nicht geklappt: ${fehlerText(res.error)}`);
      eid = res.data.id;
    } else {
      const res = await sb.from('events').update(daten).eq('id', id);
      if (res.error) return formFehler(ev.target, `Speichern hat nicht geklappt: ${fehlerText(res.error)}`);
      await sb.from('event_children').delete().eq('event_id', id);
    }
    const res2 = await sb.from('event_children').insert(gewaehlt.map((c) => ({ event_id: eid, child_id: c })));
    if (res2.error) return formFehler(ev.target, `Speichern hat nicht geklappt: ${fehlerText(res2.error)}`);
    toast('Gespeichert');
    location.hash = '#/admin/events';
  });

  const del = document.getElementById('loeschen');
  if (del) del.onclick = async () => {
    if (!confirm('Event löschen? Die Wünsche bleiben im Wunschpool erhalten.')) return;
    const { error } = await sb.from('events').delete().eq('id', id);
    if (error) return toast(fehlerText(error), true);
    toast('Gelöscht');
    location.hash = '#/admin/events';
  };

  const abs = document.getElementById('abschliessen');
  if (abs) abs.onclick = async () => {
    const { data, error } = await sb.from('wishes').select('id, reservations(released_at)').eq('event_id', id).is('gifted_at', null);
    if (error) return toast(fehlerText(error), true);
    const reserviert = data.filter((w) => aktiveReservierung(w)).map((w) => w.id);
    const frei = data.filter((w) => !aktiveReservierung(w)).map((w) => w.id);
    if (!confirm(`${reserviert.length} reservierte Wünsche als verschenkt markieren und ${frei.length} freie zurück in den Pool legen?`)) return;
    if (reserviert.length) {
      const r = await sb.from('wishes').update({ gifted_at: new Date().toISOString(), gifted_event_id: id }).in('id', reserviert);
      if (r.error) return toast(fehlerText(r.error), true);
    }
    if (frei.length) {
      const r = await sb.from('wishes').update({ event_id: null }).in('id', frei);
      if (r.error) return toast(fehlerText(r.error), true);
    }
    toast('Event abgeschlossen');
  };
}

// ---------- Personen / Kontrollzentrum ----------
const linkFuer = (tok) => `${location.origin}${location.pathname}#/link/${tok}`;
const whatsapp = (pname, tok) => `https://wa.me/?text=${encodeURIComponent(
  `Hallo ${pname}! Hier ist dein persönlicher Link zur Wunschkiste von Noah und Jonah: ${linkFuer(tok)}\n\nBitte nicht weiterleiten – der Link ist nur für dich.`)}`;

async function personen() {
  const [ov, toks] = await Promise.all([
    sb.from('gifter_overview').select('*').order('name'),
    sb.from('gifters').select('id, token_plain'),
  ]);
  if (ov.error) throw ov.error;
  const tok = Object.fromEntries((toks.data || []).map((t) => [t.id, t.token_plain]));
  const STATUS = { aktiv: ['gut', 'Aktiv'], eingeladen: ['vielleicht', 'Eingeladen'], gesperrt: ['hat_schon', 'Gesperrt'] };

  const karte = (p) => {
    const [cls, txt] = STATUS[p.status];
    const warn = p.device_count >= 3;
    return `
      <div class="karte ${p.status === 'gesperrt' ? 'gesperrt' : ''} ${warn ? 'warnung' : ''}">
        <div class="row" style="flex-wrap:nowrap;gap:12px">
          <div class="avatar" aria-hidden="true">${esc(p.name.charAt(0))}</div>
          <div style="flex:1;min-width:0"><strong>${esc(p.name)}</strong>${p.role_label ? `<div class="leise klein">${esc(p.role_label)}</div>` : ''}</div>
          <span class="pill ${cls}">${txt}</span>
        </div>
        <p class="leise klein">Zuletzt ${esc(zeitpunkt(p.last_seen_at))} · ${p.active_reservations} Reservierung${p.active_reservations === 1 ? '' : 'en'} · ${p.open_ideas} offene Idee${p.open_ideas === 1 ? '' : 'n'} · ${p.device_count} Gerät${p.device_count === 1 ? '' : 'e'}</p>
        ${warn ? '<div class="hinweis gold">Link auf mehreren Geräten genutzt – evtl. weitergeleitet?</div>' : ''}
        <div class="drei">
          ${tok[p.id] && p.status !== 'gesperrt' ? `<a class="knopf klein zweit" href="${esc(whatsapp(p.name, tok[p.id]))}" target="_blank" rel="noopener">Link teilen</a>` : '<span></span>'}
          <button class="knopf klein zweit" data-neu="${p.id}" data-name="${esc(p.name)}">Neuer Link</button>
          ${p.status === 'gesperrt'
            ? `<button class="knopf klein zweit" data-entsperren="${p.id}">Entsperren</button>`
            : `<button class="knopf klein rot" data-sperren="${p.id}" data-name="${esc(p.name)}">Sperren</button>`}
        </div>
        <button class="knopf link klein" style="align-self:flex-start" data-loeschen="${p.id}" data-name="${esc(p.name)}">Person löschen</button>
      </div>`;
  };

  render(`
    ${await nav('personen')}
    <a class="knopf breit" href="#/admin/person/neu">Person einladen</a>
    <div class="stack">${(ov.data || []).map(karte).join('') || '<div class="karte"><p>Noch niemand eingeladen.</p><p class="leise klein">Lade die erste Person ein, damit sie die Wünsche sehen und reservieren kann.</p></div>'}</div>`);
  navEvents();

  document.querySelectorAll('[data-neu]').forEach((b) => b.onclick = async () => {
    if (!confirm(`Neuen Link für ${b.dataset.name} erzeugen? Der alte Link funktioniert dann nicht mehr.`)) return;
    const { data, error } = await sb.rpc('admin_new_link', { p_gifter: b.dataset.neu });
    if (error) return toast(fehlerText(error), true);
    linkZeigen(b.dataset.name, data);
  });
  document.querySelectorAll('[data-sperren]').forEach((b) => b.onclick = async () => {
    if (!confirm(`${b.dataset.name} sperren? Der Link funktioniert dann nicht mehr.`)) return;
    const { error } = await sb.from('gifters').update({ status: 'gesperrt' }).eq('id', b.dataset.sperren);
    if (error) return toast(fehlerText(error), true);
    personen();
  });
  document.querySelectorAll('[data-loeschen]').forEach((b) => b.onclick = async () => {
    if (!confirm(`${b.dataset.name} endgültig löschen? Reservierungen und Ideen dieser Person werden ebenfalls gelöscht. Das lässt sich nicht rückgängig machen.`)) return;
    const { error } = await sb.from('gifters').delete().eq('id', b.dataset.loeschen);
    if (error) return toast(fehlerText(error), true);
    toast(`${b.dataset.name} gelöscht`);
    personen();
  });
  document.querySelectorAll('[data-entsperren]').forEach((b) => b.onclick = async () => {
    const { error } = await sb.from('gifters').update({ status: 'aktiv' }).eq('id', b.dataset.entsperren);
    if (error) return toast(fehlerText(error), true);
    personen();
  });
}

function linkZeigen(pname, tok) {
  render(`
    <a class="zurueck" href="#/admin/personen">${icon.zurueck} Personen</a>
    <h1>Link für ${esc(pname)}</h1>
    <div class="karte">
      <p>Schick diesen Link an ${esc(pname)}. Wer ihn öffnet, ist automatisch als ${esc(pname)} angemeldet.</p>
      <div class="linkbox">${esc(linkFuer(tok))}</div>
      <a class="knopf gross" href="${esc(whatsapp(pname, tok))}" target="_blank" rel="noopener">Per WhatsApp senden</a>
      <button class="knopf zweit" id="kopieren">Link kopieren</button>
    </div>`);
  document.getElementById('kopieren').onclick = async () => {
    try { await navigator.clipboard.writeText(linkFuer(tok)); toast('Link kopiert'); }
    catch { toast('Kopieren ging nicht – bitte Link markieren.', true); }
  };
}

async function personNeu() {
  render(`
    <a class="zurueck" href="#/admin/personen">${icon.zurueck} Personen</a>
    <h1>Person einladen</h1>
    <form class="karte" id="pForm">
      <div class="feldgruppe">
        <label for="name">Name</label>
        <input id="name" name="name" class="feld" required maxlength="60" placeholder="z. B. Oma Hildegard">
      </div>
      <div class="feldgruppe">
        <label for="rolle">Beziehung <span class="leise" style="font-weight:600">(optional)</span></label>
        <input id="rolle" name="rolle" class="feld" maxlength="60" placeholder="z. B. Oma väterlicherseits">
      </div>
      <button class="knopf gross" type="submit">Link erzeugen</button>
    </form>`);
  document.getElementById('pForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const pname = String(f.get('name')).trim();
    const { data, error } = await sb.rpc('admin_create_gifter', {
      p_family: fam.family_id, p_name: pname, p_role: String(f.get('rolle') || '').trim(),
    });
    if (error) return formFehler(e.target, `Das hat nicht geklappt: ${fehlerText(error)}`);
    linkZeigen(pname, data);
  });
}

// ---------- Ideen bewerten ----------
async function ideen() {
  const { data, error } = await sb.from('ideas')
    .select('*, gifters(name), children(first_name), events(title)')
    .order('created_at', { ascending: false });
  if (error) throw error;
  // "Vielleicht" bleibt offen, damit ihr später noch entscheiden könnt
  const offen = data.filter((i) => !i.rating || i.rating === 'vielleicht');
  const erledigt = data.filter((i) => i.rating && i.rating !== 'vielleicht');

  const offenKarte = (i) => `
    <form class="karte" data-idee="${i.id}">
      <div class="row between"><p class="leise klein">${esc(i.gifters?.name)} · für ${esc(i.children?.first_name)}${i.events ? ' · ' + esc(i.events.title) : ''}</p>${i.rating === 'vielleicht' ? '<span class="pill vielleicht">Vielleicht</span>' : ''}</div>
      <h2>${esc(i.title)}</h2>
      ${i.note ? `<p>„${esc(i.note)}“</p>` : ''}
      ${safeUrl(i.url) ? `<a href="${esc(safeUrl(i.url))}" target="_blank" rel="noopener noreferrer" class="klein">Link ansehen</a>` : ''}
      <p class="klein" style="font-weight:700;color:${i.wants_to_give ? '#1F5E45' : '#4D5663'}">${i.wants_to_give ? 'Möchte es selbst schenken' : 'Nur als Vorschlag'}</p>
      <div class="wahlen zwei" role="radiogroup" aria-label="Bewertung">
        ${Object.entries(BEWERTUNG).map(([k, v]) => `<label class="wahl"><input type="radio" name="bewertung" value="${k}" required ${i.rating === k ? 'checked' : ''}>${esc(v)}</label>`).join('')}
      </div>
      <label class="feldgruppe"><span class="leise klein">Kommentar an ${esc(i.gifters?.name)} (optional)</span>
        <input name="kommentar" class="feld" maxlength="200" value="${esc(i.admin_comment || '')}"></label>
      <button class="knopf" type="submit">Bewertung speichern</button>
    </form>`;

  const erledigtKarte = (i) => `
    <div class="karte" style="gap:6px">
      <div class="row between"><strong>${esc(i.title)}</strong><span class="pill ${esc(i.rating)}">${esc(BEWERTUNG[i.rating])}</span></div>
      <p class="leise klein">${esc(i.gifters?.name)} · für ${esc(i.children?.first_name)}${i.admin_comment ? ` · „${esc(i.admin_comment)}“` : ''}</p>
    </div>`;

  render(`
    ${await nav('ideen')}
    <div class="stack">${offen.map(offenKarte).join('') || '<p class="leise">Keine neuen Ideen. Vorschläge der Schenkenden erscheinen hier.</p>'}</div>
    ${erledigt.length ? `<div class="stack"><div class="label">Bereits bewertet</div>${erledigt.map(erledigtKarte).join('')}</div>` : ''}`);
  navEvents();

  document.querySelectorAll('[data-idee]').forEach((f) => f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = new FormData(f);
    const { error } = await sb.rpc('admin_rate_idea', {
      p_idea: f.dataset.idee, p_rating: d.get('bewertung'), p_comment: String(d.get('kommentar') || '').trim() || null,
    });
    if (error) return toast(fehlerText(error), true);
    toast(d.get('bewertung') === 'gut' ? 'Übernommen in die Wunschliste' : 'Bewertung gespeichert');
    ideen();
  }));
}
