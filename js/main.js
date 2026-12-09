// Einstieg: entscheidet anhand der Adresse, welche Seite gezeigt wird
import { sb, render, icon, ladeStart } from './ui.js?v=202612091900';
import * as gifter from './gifter.js?v=202612091900';
import * as admin from './admin.js?v=202612091900';

function willkommen() {
  render(`
    <div class="kopf"><span class="marke">${icon.geschenk(28, '#1C3B6B')} Wunschkiste</span></div>
    <div class="karte stack" style="margin-top:32px">
      <h1>Willkommen bei der Wunschkiste</h1>
      <p class="leise">Bitte öffne die Seite über deinen persönlichen Link, den du von Florian oder Anna bekommen hast.</p>
    </div>
    <a class="knopf link" href="#/admin" style="align-self:center;margin-top:24px">Admin-Anmeldung</a>`);
}

function route() {
  ladeStart();
  const teile = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const [a, b, c] = teile;

  if (a === 'link' && b) return gifter.linkOeffnen(b);
  if (a === 'admin') return admin.route(b, c);

  if (!gifter.hatLink()) {
    // Admins, die die App vom Homescreen öffnen, landen direkt im Admin-Bereich
    sb.auth.getSession().then(({ data }) => (data.session ? admin.route() : willkommen()));
    return;
  }
  if (a === 'event' && b) return gifter.event(b);
  if (a === 'wunsch' && b && c) return gifter.wunsch(b, c);
  if (a === 'idee') return gifter.idee(b, c);
  return gifter.start();
}

window.addEventListener('hashchange', route);

// Tippt man auf einen Link zur Seite, auf der man schon ist, wird sie neu geladen
// (sonst passiert nichts, weil sich die Adresse nicht ändert)
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#/"]');
  if (a && a.getAttribute('href') === location.hash) {
    e.preventDefault();
    route();
  }
});
route();
