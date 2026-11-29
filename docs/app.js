"use strict";
const { REGLES_DEFAUT, filtrer } = window.Filtre;
const CLE = "mesMatchs.regles.v1";
const SPORTS = { foot: "⚽ Foot", rugby: "🏉 Rugby", basket: "🏀 Basket", tous: "Tous sports" };
const EMOJI = { foot: "⚽", rugby: "🏉", basket: "🏀" };
const TZ = "Europe/Paris";

let donnees = { matchs: [], competitions: {}, equipes: {} };
let regles = chargerRegles();

// ---------- Stockage ----------
function chargerRegles() {
  try {
    const r = JSON.parse(localStorage.getItem(CLE));
    if (Array.isArray(r)) return r;
  } catch (e) {}
  return structuredClone(REGLES_DEFAUT);
}
function sauver() {
  try { localStorage.setItem(CLE, JSON.stringify(regles)); } catch (e) {}
  afficherListe();
}

// ---------- Utilitaires ----------
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const jourCle = d => d.toLocaleDateString("fr-CA", { timeZone: TZ }); // AAAA-MM-JJ
const heure = d => d.toLocaleTimeString("fr-FR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });

function libelleJour(d) {
  const auj = jourCle(new Date()), dem = jourCle(new Date(Date.now() + 864e5)), k = jourCle(d);
  if (k === auj) return "Aujourd'hui";
  if (k === dem) return "Demain";
  return d.toLocaleDateString("fr-FR", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });
}

function classeChaine(c) {
  const n = (c || "").toLowerCase();
  if (n.includes("canal")) return "c-canal";
  if (n.includes("dazn")) return "c-dazn";
  if (n.includes("bein")) return "c-bein";
  if (n.startsWith("tf1")) return "c-tf1";
  if (n.startsWith("france")) return "c-france";
  return "";
}

function dans(d) {
  const min = Math.round((d - Date.now()) / 6e4);
  if (min < 0) return "en cours";
  if (min < 60) return `dans ${min} min`;
  const h = Math.round(min / 60);
  if (h < 36) return `dans ${h} h`;
  return `dans ${Math.round(h / 24)} j`;
}

// ---------- Liste ----------
function afficherListe() {
  const retenus = filtrer(donnees.matchs, regles);
  const ids = new Set(retenus.map(r => r.match.id));
  const voirTout = document.getElementById("voir-tout").checked;
  const lignes = voirTout
    ? donnees.matchs.map(m => retenus.find(r => r.match.id === m.id) || { match: m, regles: [], autre: true })
    : retenus;

  const prochain = retenus[0];
  document.getElementById("prochain").innerHTML = prochain ? (() => {
    const m = prochain.match, d = new Date(m.date);
    return `<div class="bloc"><div class="etiquette">Prochain match</div>
      <div class="affiche">${EMOJI[m.sport] || ""} ${esc(m.domicile)} – ${esc(m.exterieur)}</div>
      <div class="quand">${esc(libelleJour(d))}${m.heure_inconnue ? "" : " · " + heure(d)} · <b>${esc(m.diffuseur)}</b>${m.heure_inconnue ? "" : " · " + dans(d)}</div></div>`;
  })() : "";

  if (!lignes.length) {
    document.getElementById("liste").innerHTML = `<p class="vide">Aucun match ne correspond à tes règles pour l'instant.</p>`;
    return;
  }
  let html = "", jourCourant = "";
  for (const { match: m, regles: rs, autre } of lignes) {
    const d = new Date(m.date), k = jourCle(d);
    if (k !== jourCourant) { jourCourant = k; html += `<div class="jour">${esc(libelleJour(d))}</div>`; }
    const comp = donnees.competitions[m.competition]?.nom || m.competition;
    html += `<div class="match${autre ? " autre" : ""}">
      <div class="heure">${m.heure_inconnue ? "—" : heure(d)}<small>${EMOJI[m.sport] || ""}</small></div>
      <div><div class="equipes">${esc(m.domicile)} – ${esc(m.exterieur)}</div>
        <div class="meta">${esc(comp)}${rs.length ? ` · <span class="regle">${esc(rs.join(", "))}</span>` : ""}</div></div>
      <div class="chaine ${classeChaine(m.diffuseur)}">${esc(m.diffuseur)}${m.note ? `<small>${esc(m.note)}</small>` : ""}</div>
    </div>`;
  }
  document.getElementById("liste").innerHTML = html;
}

// ---------- Réglages ----------
function competitionsDuSport(sport) {
  return Object.entries(donnees.competitions).filter(([, c]) => sport === "tous" || !sport || c.sport === sport);
}

function resume(r) {
  const comps = r.competitions?.length ? r.competitions.map(c => donnees.competitions[c]?.nom || c).join(", ") : "toutes compétitions";
  const eq = r.equipes?.length ? (r.mode === "deux" ? "2 équipes parmi " : "") + r.equipes.join(", ") : "toutes équipes";
  return `${SPORTS[r.sport] || ""} · ${comps} · ${eq}`;
}

function afficherRegles(ouverte = -1) {
  const el = document.getElementById("regles");
  el.innerHTML = regles.map((r, i) => `
    <details class="regle-edit" data-i="${i}" ${i === ouverte ? "open" : ""}>
      <summary>
        <input type="checkbox" class="interrupteur" data-champ="actif" ${r.actif === false ? "" : "checked"} title="Activer">
        <span class="titre">${esc(r.nom || "Sans nom")}<span class="resume">${esc(resume(r))}</span></span>
      </summary>
      <div class="corps">
        <label class="champ">Nom<input type="text" data-champ="nom" value="${esc(r.nom)}"></label>
        <label class="champ">Sport
          <select data-champ="sport">${Object.entries(SPORTS).map(([k, v]) => `<option value="${k}" ${r.sport === k ? "selected" : ""}>${v}</option>`).join("")}</select>
        </label>
        <label class="champ">Condition
          <select data-champ="mode">
            <option value="une" ${r.mode !== "deux" ? "selected" : ""}>Au moins une équipe de la liste</option>
            <option value="deux" ${r.mode === "deux" ? "selected" : ""}>Choc : les deux équipes sont dans la liste</option>
          </select>
        </label>
        <div class="champ"><label class="champ">Compétitions</label>
          <div class="puces">${competitionsDuSport(r.sport).map(([k, c]) =>
            `<button class="puce ${r.competitions?.includes(k) ? "on" : ""}" data-comp="${k}">${esc(c.nom)}</button>`).join("")}</div>
        </div>
        <div class="champ"><label class="champ">Équipes</label>
          <div class="puces">${(r.equipes || []).map((e, j) =>
            `<button class="puce on" data-suppr-eq="${j}">${esc(e)}<span class="x">✕</span></button>`).join("")}</div>
          <div class="ajout"><input type="text" list="equipes-connues" placeholder="Ajouter une équipe…" data-nouvelle-eq><button data-ajout-eq>Ajouter</button></div>
        </div>
        <button class="suppr" data-suppr-regle>Supprimer cette règle</button>
      </div>
    </details>`).join("");
}

function majDatalist() {
  const noms = new Set(Object.values(donnees.equipes || {}).flat());
  donnees.matchs.forEach(m => { noms.add(m.domicile); noms.add(m.exterieur); });
  document.getElementById("equipes-connues").innerHTML = [...noms].sort((a, b) => a.localeCompare(b, "fr"))
    .map(n => `<option value="${esc(n)}">`).join("");
}

function brancherReglages() {
  const el = document.getElementById("regles");
  const idx = t => +t.closest("details").dataset.i;

  el.addEventListener("change", e => {
    const t = e.target, champ = t.dataset.champ;
    if (!champ) return;
    const i = idx(t), r = regles[i];
    if (champ === "actif") r.actif = t.checked;
    else r[champ] = t.value;
    if (champ === "sport") r.competitions = (r.competitions || []).filter(c => r.sport === "tous" || donnees.competitions[c]?.sport === r.sport);
    sauver();
    if (champ !== "nom") afficherRegles(champ === "actif" ? -1 : i);
    else t.closest("details").querySelector(".titre").firstChild.textContent = r.nom;
  });
  el.addEventListener("click", e => {
    const t = e.target.closest("button, .interrupteur");
    if (!t) return;
    if (t.classList.contains("interrupteur")) { e.stopPropagation(); return; }
    e.preventDefault();
    const i = idx(t), r = regles[i];
    if (t.dataset.comp) {
      r.competitions = r.competitions || [];
      const k = t.dataset.comp, p = r.competitions.indexOf(k);
      p >= 0 ? r.competitions.splice(p, 1) : r.competitions.push(k);
    } else if (t.dataset.supprEq !== undefined) {
      r.equipes.splice(+t.dataset.supprEq, 1);
    } else if (t.hasAttribute("data-ajout-eq")) {
      const inp = t.parentElement.querySelector("input");
      const v = inp.value.trim();
      if (!v) return;
      r.equipes = r.equipes || [];
      if (!r.equipes.includes(v)) r.equipes.push(v);
    } else if (t.hasAttribute("data-suppr-regle")) {
      if (!confirm(`Supprimer la règle « ${r.nom} » ?`)) return;
      regles.splice(i, 1); sauver(); afficherRegles(); return;
    }
    sauver(); afficherRegles(i);
  });
  el.addEventListener("keydown", e => {
    if (e.key === "Enter" && e.target.hasAttribute("data-nouvelle-eq")) {
      e.preventDefault(); e.target.parentElement.querySelector("button").click();
    }
  });

  document.getElementById("ajouter").onclick = () => {
    regles.push({ nom: "Nouvelle règle", sport: "foot", competitions: [], equipes: [], mode: "une" });
    sauver(); afficherRegles(regles.length - 1);
  };
  document.getElementById("defaut").onclick = () => {
    if (!confirm("Remplacer tes règles par les réglages par défaut ?")) return;
    regles = structuredClone(REGLES_DEFAUT); sauver(); afficherRegles();
  };
  document.getElementById("exporter").onclick = async () => {
    const txt = JSON.stringify(regles, null, 1);
    try { await navigator.clipboard.writeText(txt); alert("Règles copiées dans le presse-papiers."); }
    catch (e) { prompt("Copie ce texte :", txt); }
  };
  document.getElementById("importer").onclick = () => {
    const txt = prompt("Colle ici des règles exportées :");
    if (!txt) return;
    try {
      const r = JSON.parse(txt);
      if (!Array.isArray(r)) throw 0;
      regles = r; sauver(); afficherRegles();
    } catch (e) { alert("Texte non reconnu."); }
  };
}

// ---------- Navigation & chargement ----------
document.querySelectorAll("nav button").forEach(b => b.onclick = () => {
  document.querySelectorAll("nav button").forEach(x => x.classList.toggle("actif", x === b));
  document.getElementById("vue-liste").hidden = b.dataset.vue !== "liste";
  document.getElementById("vue-reglages").hidden = b.dataset.vue !== "reglages";
  if (b.dataset.vue === "reglages") afficherRegles();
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
  majDatalist();
  afficherListe();
}

brancherReglages();
charger();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
