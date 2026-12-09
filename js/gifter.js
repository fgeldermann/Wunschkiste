// Ansicht für Schenkende: Zugang nur über den persönlichen Link
import {
  sb, esc, safeUrl, render, toast, fehlerText, fehlerSeite, datumLang, STUFEN, STUFEN_ERKLAERT, BEWERTUNG,
  icon, eventBild, wunschBild, kindIndex, formFehler,
} from './ui.js?v=202612091900';

const LS_TOKEN = 'wk_token', LS_NAME = 'wk_name', LS_DEVICE = 'wk_device';

export const hatLink = () => !!localStorage.getItem(LS_TOKEN);
const token = () => localStorage.getItem(LS_TOKEN);
const name = () => localStorage.getItem(LS_NAME) || '';

function geraet() {
  let id = localStorage.getItem(LS_DEVICE);
  if (!id) {
    id = (crypto.randomUUID ? crypto.randomUUID()
      : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''));
    localStorage.setItem(LS_DEVICE, id);
  }
  return id;
}

let events = null;      // Zwischenspeicher der Events mit Wünschen
let aktivesKind = {};   // je Event das gewählte Kind
let angemeldet = false; // in dieser Sitzung schon per Link angemeldet

// Link öffnen: Schlüssel merken, anmelden, Adresse bereinigen
export async function linkOeffnen(tok) {
  render('<p class="loading">Einen Moment …</p>');
  const { data, error } = await sb.rpc('gifter_login', { p_token: tok, p_device: geraet() });
  if (error || !data || !data.length) {
    localStorage.removeItem(LS_TOKEN);
    render(`
      <div class="karte stack" style="margin-top:40px">
        <h1>Dieser Link funktioniert nicht</h1>
        <p class="leise">Vielleicht wurde er erneuert. Bitte frag Florian oder Anna nach deinem aktuellen Link.</p>
      </div>`);
    return;
  }
  localStorage.setItem(LS_TOKEN, tok);
  localStorage.setItem(LS_NAME, data[0].name);
  angemeldet = true;
  events = null;
  history.replaceState(null, '', location.pathname + '#/start');
  start();
}

// Beim Start der App kurz anmelden ("zuletzt gesehen" aktualisieren)
async function sicherAngemeldet() {
  if (angemeldet) return true;
  const { data, error } = await sb.rpc('gifter_login', { p_token: token(), p_device: geraet() });
  if (error || !data || !data.length) {
    localStorage.removeItem(LS_TOKEN);
    render(`
      <div class="karte stack" style="margin-top:40px">
        <h1>Dein Link ist nicht mehr gültig</h1>
        <p class="leise">Bitte frag Florian oder Anna nach deinem aktuellen Link.</p>
      </div>`);
    return false;
  }
  localStorage.setItem(LS_NAME, data[0].name);
  angemeldet = true;
  return true;
}

async function ladeEvents(neu = false) {
  if (events && !neu) return events;
  const { data, error } = await sb.rpc('gifter_events', { p_token: token() });
  if (error) throw error;
  events = (data || []).map((e) => ({ ...e, children: e.children || [], wishes: e.wishes || [] }));
  return events;
}

const kopf = () => `
  <div class="kopf">
    <a class="marke" href="#/start">${icon.geschenk(28, '#1C3B6B')} Wunschkiste</a>
    <div class="avatar" aria-hidden="true">${esc(name().charAt(0) || '?')}</div>
  </div>`;

const zurueck = (href, text) => `<a class="zurueck" href="${href}">${icon.zurueck} ${esc(text)}</a>`;

// ---------- Startseite ----------
export async function start() {
  if (!(await sicherAngemeldet())) return;
  let evs;
  try { evs = await ladeEvents(true); } catch (e) { return fehlerSeite(e, '#/start'); }

  const kinderNamen = [...new Map(evs.flatMap((e) => e.children).map((k) => [k.id, k.name])).values()];
  const meine = evs.flatMap((e) => e.wishes.filter((w) => w.reserved_by_me).map((w) => ({ e, w })));
  const kindName = (e, id) => e.children.find((k) => k.id === id)?.name || '';

  const karten = evs.map((e) => {
    const frei = e.wishes.filter((w) => !w.reserved_by).length;
    return `
      <a class="karte" href="#/event/${e.id}">
        ${eventBild(e)}
        <div class="stack" style="gap:6px">
          <h2>${esc(e.title)}</h2>
          <p class="leise">${esc(datumLang(e.date))}</p>
          <div class="row">
            ${e.children.map((k) => `<span class="pill kind-${kindIndex(e.children, k.id)}">${esc(k.name)}</span>`).join('')}
            <span class="frei" style="margin-left:auto">${e.wishes.length ? `${frei} von ${e.wishes.length} frei` : 'noch keine Wünsche'}</span>
          </div>
        </div>
      </a>`;
  }).join('');

  render(`
    ${kopf()}
    <div class="stack" style="gap:6px">
      <h1>Hallo ${esc(name())}</h1>
      <p class="leise">${kinderNamen.length ? `Hier findest du die Wünsche von ${esc(kinderNamen.join(' und '))}.` : 'Hier findest du die Wunschlisten.'}</p>
    </div>
    <div class="stack">
      <div class="label">Anstehende Events</div>
      ${karten || '<div class="karte"><p>Gerade steht kein Event an.</p><p class="leise klein">Sobald Florian und Anna ein neues Event anlegen, erscheint es hier. Du kannst diese Seite einfach wieder öffnen.</p></div>'}
    </div>
    ${meine.length ? `
    <div class="stack">
      <div class="label">Meine Reservierungen</div>
      ${meine.map(({ e, w }) => `
        <a class="karte wunsch eigen" href="#/wunsch/${e.id}/${w.id}">
          ${wunschBild(w)}
          <div class="wunsch-text">
            <div class="wunsch-titel"><span>${esc(w.title)}</span></div>
            <p class="leise klein">Für ${esc(kindName(e, w.child_id))} · ${esc(e.title)}</p>
          </div>
        </a>`).join('')}
    </div>` : ''}
    ${evs.length ? '<a class="knopf gross" href="#/idee">Eigene Idee vorschlagen</a>' : ''}`);
}

// ---------- Event mit Wünschen ----------
function wunschKarte(e, w) {
  let status;
  if (w.reserved_by_me) status = '<span class="meins">Von dir reserviert</span>';
  else if (w.reserved_by) status = `<span class="vergeben">${icon.schloss} Reserviert von ${esc(w.reserved_by)}</span>`;
  else status = '<span class="frei">Frei</span>';
  return `
    <a class="karte wunsch${w.reserved_by_me ? ' eigen' : ''}" href="#/wunsch/${e.id}/${w.id}">
      ${wunschBild(w)}
      <div class="wunsch-text">
        <div class="wunsch-titel">${w.is_heart ? icon.herz : ''}<span>${esc(w.title)}</span></div>
        <div class="row"><span class="pill ${esc(w.level)}">${esc(STUFEN[w.level] || '')}</span>${w.price_range ? `<span class="leise klein">${esc(w.price_range)}</span>` : ''}</div>
        <div>${status}</div>
      </div>
    </a>`;
}

export async function event(id) {
  if (!(await sicherAngemeldet())) return;
  let evs;
  try { evs = await ladeEvents(); } catch (e) { return fehlerSeite(e, '#/start'); }
  const e = evs.find((x) => x.id === id);
  if (!e) { location.hash = '#/start'; return; }

  if (!aktivesKind[id] || !e.children.some((k) => k.id === aktivesKind[id])) aktivesKind[id] = e.children[0]?.id;
  const kind = aktivesKind[id];
  const liste = e.wishes.filter((w) => w.child_id === kind);

  const tabs = e.children.length > 1 ? `
    <div class="tabs" role="group" aria-label="Kind auswählen">
      ${e.children.map((k) => {
        const n = e.wishes.filter((w) => w.child_id === k.id).length;
        return `<button type="button" aria-pressed="${k.id === kind}" class="${k.id === kind ? 'aktiv' : ''}" data-kind="${k.id}">${esc(k.name)} · ${n}</button>`;
      }).join('')}
    </div>` : '';

  render(`
    ${zurueck('#/start', 'Alle Events')}
    ${eventBild(e, true)}
    <div class="stack" style="gap:4px">
      <h1>${esc(e.title)}</h1>
      <p class="leise">${esc(datumLang(e.date))}</p>
      ${e.description ? `<p style="margin-top:6px">${esc(e.description)}</p>` : ''}
    </div>
    ${tabs}
    <div class="stack">
      ${liste.map((w) => wunschKarte(e, w)).join('') || '<div class="karte"><p>Hier stehen noch keine Wünsche.</p><p class="leise klein">Du hast eine Idee? Schlag sie Florian und Anna vor.</p></div>'}
    </div>
    <a class="knopf zweit breit" href="#/idee/${e.id}/${kind || ''}">Eigene Idee für dieses Event</a>`);

  document.querySelectorAll('[data-kind]').forEach((b) => b.addEventListener('click', () => {
    aktivesKind[id] = b.dataset.kind;
    event(id);
  }));
}

// ---------- Wunschdetail ----------
export async function wunsch(eventId, wunschId) {
  if (!(await sicherAngemeldet())) return;
  let evs;
  try { evs = await ladeEvents(); } catch (e) { return fehlerSeite(e, '#/start'); }
  const e = evs.find((x) => x.id === eventId);
  const w = e && e.wishes.find((x) => x.id === wunschId);
  if (!w) { location.hash = '#/start'; return; }
  const kind = e.children.find((k) => k.id === w.child_id);
  const shop = safeUrl(w.url);

  let aktion;
  if (w.reserved_by_me) {
    aktion = `
      <div class="hinweis gruen" style="text-align:center;font-weight:800;font-size:18px;padding:16px">Von dir reserviert</div>
      <button class="knopf link" id="loesen">Reservierung lösen</button>`;
  } else if (w.reserved_by) {
    aktion = `<div class="hinweis gold" style="text-align:center">Schon reserviert von ${esc(w.reserved_by)}</div>`;
  } else {
    aktion = `
      <button class="knopf gross" id="reservieren">Ich schenke das</button>
      <p class="leise klein" style="text-align:center">Alle sehen dann, dass du das schenkst. Du kannst es jederzeit wieder freigeben.</p>`;
  }

  render(`
    ${zurueck(`#/event/${e.id}`, `${e.title}${kind ? ' · ' + kind.name : ''}`)}
    ${wunschBild(w, true)}
    <div class="stack" style="gap:8px">
      ${w.is_heart ? `<div class="row" style="font-weight:800;color:#5C4200;font-size:14px">${icon.herz} Herzenswunsch</div>` : ''}
      <h1>${esc(w.title)}</h1>
      <div class="row"><span class="pill ${esc(w.level)}">${esc(STUFEN[w.level] || '')}</span>${w.price_range ? `<span class="leise">${esc(w.price_range)}</span>` : ''}</div>
    </div>
    <div class="karte">
      <div><div class="label" style="font-size:13px">Wie genau?</div><p>${esc(STUFEN_ERKLAERT[w.level] || '')}</p></div>
      ${w.note ? `<div style="border-top:1px solid #E9E4D8;padding-top:10px"><div class="label" style="font-size:13px">Hinweis von Florian und Anna</div><p>${esc(w.note)}</p></div>` : ''}
    </div>
    ${shop ? `<a class="knopf zweit breit" href="${esc(shop)}" target="_blank" rel="noopener noreferrer">Im Shop ansehen ${icon.extern}</a>` : ''}
    <div class="stack" style="gap:8px">${aktion}</div>`);

  const r = document.getElementById('reservieren');
  if (r) r.addEventListener('click', async () => {
    r.disabled = true;
    r.textContent = 'Wird reserviert …';
    const { error } = await sb.rpc('gifter_reserve', { p_token: token(), p_wish: w.id });
    if (error) { toast(fehlerText(error), true); r.disabled = false; await ladeEvents(true); return wunsch(eventId, wunschId); }
    toast('Reserviert – danke!');
    await ladeEvents(true);
    wunsch(eventId, wunschId);
  });
  const l = document.getElementById('loesen');
  if (l) l.addEventListener('click', async () => {
    l.disabled = true;
    const { error } = await sb.rpc('gifter_release', { p_token: token(), p_wish: w.id });
    if (error) { l.disabled = false; return toast(fehlerText(error), true); }
    await ladeEvents(true);
    wunsch(eventId, wunschId);
    toast('Reservierung gelöst', false, {
      text: 'Rückgängig',
      fn: async () => {
        const res = await sb.rpc('gifter_reserve', { p_token: token(), p_wish: w.id });
        if (res.error) return toast(fehlerText(res.error), true);
        await ladeEvents(true);
        wunsch(eventId, wunschId);
        toast('Wieder für dich reserviert');
      },
    });
  });
}

// ---------- Idee vorschlagen ----------
export async function idee(vorEvent, vorKind) {
  if (!(await sicherAngemeldet())) return;
  let evs, meine;
  try {
    evs = await ladeEvents();
    const res = await sb.rpc('gifter_my_ideas', { p_token: token() });
    if (res.error) throw res.error;
    meine = res.data || [];
  } catch (e) { return fehlerSeite(e, '#/start'); }
  if (!evs.length) { location.hash = '#/start'; return; }

  const kinder = [...new Map(evs.flatMap((e) => e.children).map((k) => [k.id, k])).values()];
  const startKind = kinder.some((k) => k.id === vorKind) ? vorKind : kinder[0]?.id;

  const liste = meine.map((i) => {
    let zeile;
    if (!i.rating) zeile = '<span class="leise klein">Noch nicht angesehen</span>';
    else zeile = `<span class="pill ${esc(i.rating)}">${esc(BEWERTUNG[i.rating])}</span>`;
    return `
      <div class="karte" style="gap:6px">
        <div class="row between"><strong>${esc(i.title)}</strong>${zeile}</div>
        ${i.accepted ? '<p class="leise klein">Übernommen in die Wunschliste</p>' : ''}
        ${i.admin_comment ? `<p class="leise klein">„${esc(i.admin_comment)}“</p>` : ''}
      </div>`;
  }).join('');

  render(`
    ${zurueck(vorEvent ? `#/event/${vorEvent}` : '#/start', 'Zurück')}
    <div class="stack" style="gap:6px">
      <h1>Idee vorschlagen</h1>
      <p class="leise">Nur Florian und Anna sehen deine Idee. Passt sie, wird sie für dich reserviert.</p>
    </div>
    <form class="karte" id="ideeForm">
      <div class="feldgruppe">
        <div class="titel" id="fuerWen">Für wen?</div>
        <div class="wahlen" role="radiogroup" aria-labelledby="fuerWen">
          ${kinder.map((k) => `<label class="wahl"><input type="radio" name="kind" value="${k.id}" ${k.id === startKind ? 'checked' : ''}>${esc(k.name)}</label>`).join('')}
        </div>
      </div>
      <div class="feldgruppe">
        <label for="anlass">Zu welchem Anlass?</label>
        <select id="anlass" class="feld" name="event">
          ${evs.map((e) => `<option value="${e.id}" ${e.id === vorEvent ? 'selected' : ''}>${esc(e.title)}</option>`).join('')}
        </select>
      </div>
      <div class="feldgruppe">
        <label for="titel">Was möchtest du vorschlagen?</label>
        <input id="titel" name="titel" class="feld" required maxlength="120">
      </div>
      <div class="feldgruppe">
        <label for="link">Link zum Shop <span class="leise" style="font-weight:600">(optional)</span></label>
        <input id="link" name="link" class="feld" type="text" inputmode="url" autocomplete="off" placeholder="z. B. www.shop.de/…">
      </div>
      <div class="feldgruppe">
        <label for="notiz">Notiz <span class="leise" style="font-weight:600">(optional)</span></label>
        <textarea id="notiz" name="notiz" class="feld" maxlength="500"></textarea>
      </div>
      <label class="haken"><input type="checkbox" name="selbst" checked> Ich möchte das selbst schenken</label>
      <button class="knopf gross" type="submit">Idee senden</button>
    </form>
    ${liste ? `<div class="stack"><div class="label">Deine bisherigen Ideen</div>${liste}</div>` : ''}`);

  document.getElementById('ideeForm').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    const btn = ev.target.querySelector('button[type=submit]');
    btn.disabled = true;
    btn.textContent = 'Wird gesendet …';
    const { error } = await sb.rpc('gifter_submit_idea', {
      p_token: token(),
      p_child: f.get('kind'),
      p_event: f.get('event'),
      p_title: String(f.get('titel')).trim(),
      p_url: safeUrl(f.get('link')) || null,
      p_note: String(f.get('notiz') || '').trim() || null,
      p_wants_to_give: f.get('selbst') === 'on',
    });
    if (error) { btn.disabled = false; btn.textContent = 'Idee senden'; return formFehler(ev.target, `Das hat nicht geklappt: ${fehlerText(error)} Deine Eingaben sind noch da – bitte nochmal senden.`); }
    toast('Danke! Deine Idee ist angekommen.');
    idee(vorEvent, vorKind);
  });
}
