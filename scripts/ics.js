#!/usr/bin/env node
// Génère docs/mes-matchs.ics (calendrier à s'abonner dans Outlook, Google Agenda...)
// à partir de docs/matchs.json, filtré avec les réglages de data/prefs.json.
// Le filtrage réutilise docs/filtre.js : même résultat que dans l'app.
"use strict";
const fs = require("fs");
const path = require("path");
const { PREFS_DEFAUT, filtrer } = require("../docs/filtre.js");

const RACINE = path.join(__dirname, "..");
const { matchs, competitions } = JSON.parse(fs.readFileSync(path.join(RACINE, "docs/matchs.json"), "utf8"));

let prefs = PREFS_DEFAUT, origine = "réglages par défaut (data/prefs.json absent)";
const fPrefs = path.join(RACINE, "data/prefs.json");
if (fs.existsSync(fPrefs)) {
  prefs = JSON.parse(fs.readFileSync(fPrefs, "utf8"));
  origine = "data/prefs.json";
}

const EMOJI = { foot: "⚽", rugby: "🏉", basket: "🏀" };
const DUREE_MIN = { foot: 120, rugby: 120, basket: 120 };

const esc = s => String(s || "").replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");
const utc = d => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const jourParis = d => d.toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" }).replace(/-/g, "");

// Lignes limitées à 75 octets (norme iCalendar), coupées sans casser les caractères accentués
function plier(ligne) {
  const out = [];
  let cur = "", taille = 0, max = 75;
  for (const ch of ligne) {
    const n = Buffer.byteLength(ch);
    if (taille + n > max) { out.push(cur); cur = " "; taille = 1; max = 75; }
    cur += ch; taille += n;
  }
  out.push(cur);
  return out.join("\r\n");
}

const lignes = [
  "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//mes-matchs//FR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
  "X-WR-CALNAME:Mes matchs", "X-WR-TIMEZONE:Europe/Paris",
  "REFRESH-INTERVAL;VALUE=DURATION:PT6H", "X-PUBLISHED-TTL:PT6H",
];

const retenus = filtrer(matchs, prefs);
for (const { match: m, raison } of retenus) {
  const debut = new Date(m.date);
  const comp = competitions?.[m.competition]?.nom || m.competition;
  lignes.push("BEGIN:VEVENT", `UID:${m.id}@mes-matchs`, `DTSTAMP:${utc(debut)}`);
  if (m.heure_inconnue) {
    const fin = new Date(debut.getTime() + 864e5);
    lignes.push(`DTSTART;VALUE=DATE:${jourParis(debut)}`, `DTEND;VALUE=DATE:${jourParis(fin)}`);
  } else {
    const fin = new Date(debut.getTime() + DUREE_MIN[m.sport] * 6e4);
    lignes.push(`DTSTART:${utc(debut)}`, `DTEND:${utc(fin)}`);
  }
  lignes.push(
    `SUMMARY:${esc(`${EMOJI[m.sport] || ""} ${m.domicile} – ${m.exterieur} (${m.diffuseur})`.trim())}`,
    `LOCATION:${esc(m.diffuseur)}`,
    `DESCRIPTION:${esc([comp, raison, m.note, m.heure_inconnue ? "Heure pas encore connue" : ""].filter(Boolean).join("\n"))}`,
    "TRANSP:TRANSPARENT", // n'apparaît pas comme « occupé »
  );
  if (!m.heure_inconnue) {
    lignes.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(`${m.domicile} – ${m.exterieur}`)}`, "TRIGGER:-PT30M", "END:VALARM");
  }
  lignes.push("END:VEVENT");
}
lignes.push("END:VCALENDAR");

fs.writeFileSync(path.join(RACINE, "docs/mes-matchs.ics"), lignes.map(plier).join("\r\n") + "\r\n");
console.error(`${retenus.length} matchs dans docs/mes-matchs.ics — ${origine}`);
