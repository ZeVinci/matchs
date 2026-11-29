"use strict";
const { PREFS_DEFAUT, filtrer, etat, basculer, norm } = window.Filtre;
const CLE = "mesMatchs.prefs.v2";
const EMOJI = { foot: "⚽", rugby: "🏉", basket: "🏀" };
const SPORTS_FRANCE = { foot: "⚽ Foot", rugby: "🏉 Rugby", basket: "🏀 Basket" };
const TZ = "Europe/Paris";

let donnees = { matchs: [], competitions: {} };
let prefs = chargerPrefs();
const ouvertes = new Set(); // compétitions dépliées dans les Réglages

// ---------- Stockage ----------
function chargerPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem(CLE));
    if (p && typeof p === "object" && p.competitions) return p;
  } catch (e) {}
  return structuredClone(PREFS_DEFAUT);
}
function sauver() {
  try { localStorage.setItem(CLE, JSON.stringify(prefs)); } catch (e) {}
  afficherListe();
}

// ---------- Utilitaires ----------
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const jourCle = d => d.toLocaleDateString("fr-CA", { timeZone: TZ });
const heure = d => d.toLocaleTimeString("fr-FR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });

function libelleJour(d) {
  const k = jourCle(d);
  if (k === jourCle(new Date())) return "Aujourd'hui";
  if (k === jourCle(new Date(Date.now() + 864e5))) return "Demain";
  return d.toLocaleDateString("fr-FR", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });
}

function classeChaine(c) {
  const n = (c || "").toLowerCase();
  if (n.includes("canal")) return "c-canal";
  if (n.includes("dazn")) return "c-dazn";
  if (n.includes("bein")) return "c-bein";
  if (n.includes("ligue 1")) return "c-l1";
  if (n.startsWith("tf1")) return "c-tf1";
  if (n.startsWith("france")) return "c-france";
  return "";
}

function dans(d) {
  const min = Math.round((d - Date.now()) / 6e4);
  if (min < 0) return "en cours";
  if (min < 60) return `dans ${min} min`;
  const h = Math.round(min / 60);
  return h < 36 ? `dans ${h} h` : `dans ${Math.round(h / 24)} j`;
}

// ---------- Liste ----------
function afficherListe() {
  const retenus = filtrer(donnees.matchs, prefs);
  const voirTout = document.getElementById("voir-tout").checked;
  const lignes = voirTout
    ? donnees.matchs.map(m => retenus.find(r => r.match === m) || { match: m, raison: "", autre: true })
    : retenus;

  const p = retenus[0];
  document.getElementById("prochain").innerHTML = p ? (() => {
    const m = p.match, d = new Date(m.date);
    return `<div class="bloc"><div class="etiquette">Prochain match</div>
      <div class="affiche">${EMOJI[m.sport] || ""} ${esc(m.domicile)} – ${esc(m.exterieur)}</div>
      <div class="quand">${esc(libelleJour(d))}${m.heure_inconnue ? "" : " · " + heure(d)} · <b>${esc(m.diffuseur)}</b>${m.heure_inconnue ? "" : " · " + dans(d)}</div></div>`;
  })() : "";

  if (!lignes.length) {
    document.getElementById("liste").innerHTML = `<p class="vide">Aucun match ne correspond à tes réglages pour l'instant.</p>`;
    return;
  }
  let html = "", jourCourant = "";
  for (const { match: m, raison, autre } of lignes) {
    const d = new Date(m.date), k = jourCle(d);
    if (k !== jourCourant) { jourCourant = k; html += `<div class="jour">${esc(libelleJour(d))}</div>`; }
    const comp = donnees.competitions[m.competition]?.nom || m.competition;
    html += `<div class="match${autre ? " autre" : ""}">
      <div class="heure">${m.heure_inconnue ? "—" : heure(d)}<small>${EMOJI[m.sport] || ""}</small></div>
      <div><div class="equipes">${esc(m.domicile)} – ${esc(m.exterieur)}</div>
        <div class="meta">${esc(comp)}${raison ? ` · <span class="regle">${esc(raison)}</span>` : ""}</div></div>
      <div class="chaine ${classeChaine(m.diffuseur)}">${esc(m.diffuseur)}${m.note ? `<small>${esc(m.note)}</small>` : ""}</div>
    </div>`;
  }
  document.getElementById("liste").innerHTML = html;
}

// ---------- Réglages ----------
function afficherFrance() {
  document.getElementById("france").innerHTML = Object.entries(SPORTS_FRANCE).map(([s, lib]) =>
    `<button class="puce ${prefs.france?.[s] ? "tous" : ""}" data-sport="${s}">${prefs.france?.[s] ? "✓ " : ""}${lib}</button>`).join("");
}

function equipesDe(comp) {
  // Équipes engagées (selon la collecte) + celles déjà choisies, même si absentes de la liste
  const liste = [...(donnees.competitions[comp]?.equipes || [])];
  const c = prefs.competitions?.[comp] || {};
  for (const e of [...(c.tous || []), ...(c.chocs || [])]) if (!liste.includes(e)) liste.push(e);
  return liste.sort((a, b) => norm(a).localeCompare(norm(b)));
}

function resumeComp(comp) {
  const c = prefs.competitions?.[comp] || {};
  const parts = [];
  if (c.tous?.length) parts.push("★ " + c.tous.join(", "));
  if (c.chocs?.length) parts.push(`⚔ ${c.chocs.length} équipe${c.chocs.length > 1 ? "s" : ""}`);
  return parts.join(" · ") || "rien de suivi";
}

function afficherCompetitions() {
  const comps = Object.entries(donnees.competitions).filter(([, c]) => c.clubs);
  // Si les données ne sont pas encore chargées, montrer au moins les compétitions déjà réglées
  if (!comps.length) Object.keys(prefs.competitions || {}).forEach(k => comps.push([k, { nom: k }]));
  document.getElementById("competitions").innerHTML = comps.map(([k, c]) => {
    const equipes = equipesDe(k);
    return `<details class="regle-edit" data-comp="${k}" ${ouvertes.has(k) ? "open" : ""}>
      <summary><span class="titre">${esc(c.nom)}<span class="resume">${esc(resumeComp(k))}</span></span><span class="chevron">›</span></summary>
      <div class="corps">
        ${equipes.length ? `<div class="puces">${equipes.map(e => {
          const s = etat(prefs, k, e);
          return `<button class="puce ${s}" data-equipe="${esc(e)}">${s === "tous" ? "★ " : s === "chocs" ? "⚔ " : ""}${esc(e)}</button>`;
        }).join("")}</div>` : `<p class="aide">La liste des équipes arrivera avec la prochaine collecte.</p>`}
        ${(prefs.competitions?.[k]?.tous?.length || prefs.competitions?.[k]?.chocs?.length)
          ? `<button class="lien" data-effacer>Tout désélectionner</button>` : ""}
      </div>
    </details>`;
  }).join("");
}

function afficherReglages() { afficherFrance(); afficherCompetitions(); }

const urlIcs = new URL("mes-matchs.ics", location.href).href;
document.getElementById("url-ics").value = urlIcs;
document.getElementById("copier-ics").onclick = async () => {
  try { await navigator.clipboard.writeText(urlIcs); alert("Adresse copiée."); }
  catch (e) { prompt("Copie cette adresse :", urlIcs); }
};

function brancherReglages() {
  document.getElementById("france").addEventListener("click", e => {
    const b = e.target.closest("[data-sport]");
    if (!b) return;
    prefs.france ||= {};
    prefs.france[b.dataset.sport] = !prefs.france[b.dataset.sport];
    sauver(); afficherFrance();
  });

  const zone = document.getElementById("competitions");
  zone.addEventListener("toggle", e => {
    const d = e.target.closest("details");
    if (d) d.open ? ouvertes.add(d.dataset.comp) : ouvertes.delete(d.dataset.comp);
  }, true);
  zone.addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b) return;
    const comp = b.closest("details").dataset.comp;
    if (b.dataset.equipe !== undefined) basculer(prefs, comp, b.dataset.equipe);
    else if (b.hasAttribute("data-effacer")) prefs.competitions[comp] = { tous: [], chocs: [] };
    sauver(); afficherCompetitions();
  });

  document.getElementById("defaut").onclick = () => {
    if (!confirm("Revenir aux réglages par défaut ?")) return;
    prefs = structuredClone(PREFS_DEFAUT); sauver(); afficherReglages();
  };
  document.getElementById("exporter").onclick = async () => {
    const txt = JSON.stringify(prefs);
    try { await navigator.clipboard.writeText(txt); alert("Réglages copiés dans le presse-papiers."); }
    catch (e) { prompt("Copie ce texte :", txt); }
  };
  document.getElementById("importer").onclick = () => {
    const txt = prompt("Colle ici des réglages exportés :");
    if (!txt) return;
    try {
      const p = JSON.parse(txt);
      if (!p || !p.competitions) throw 0;
      prefs = p; sauver(); afficherReglages();
    } catch (e) { alert("Texte non reconnu."); }
  };
}

// ---------- Navigation & chargement ----------
document.querySelectorAll("nav button").forEach(b => b.onclick = () => {
  document.querySelectorAll("nav button").forEach(x => x.classList.toggle("actif", x === b));
  document.getElementById("vue-liste").hidden = b.dataset.vue !== "liste";
  document.getElementById("vue-reglages").hidden = b.dataset.vue !== "reglages";
  if (b.dataset.vue === "reglages") afficherReglages();
});
document.getElementById("voir-tout").onchange = afficherListe;

async function charger() {
  try {
    const r = await fetch("matchs.json", { cache: "no-cache" });
    donnees = await r.json();
    const maintenant = Date.now();
    donnees.matchs = donnees.matchs.filter(m => new Date(m.date).getTime() > maintenant - (m.heure_inconnue ? 864e5 : 3 * 36e5));
    const g = new Date(donnees.genere);
    document.getElementById("maj").textContent =
      `Données du ${g.toLocaleString("fr-FR", { timeZone: TZ, dateStyle: "short", timeStyle: "short" })} · ` +
      Object.entries(donnees.sources || {}).map(([k, v]) => `${k} : ${v}`).join(" · ");
  } catch (e) {
    document.getElementById("maj").textContent = "Impossible de charger les matchs (hors ligne ?)";
  }
  afficherListe();
  if (!document.getElementById("vue-reglages").hidden) afficherReglages();
}

brancherReglages();
charger();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
