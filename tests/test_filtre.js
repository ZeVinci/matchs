// node tests/test_filtre.js  (après FIXTURES_DIR=tests/fixtures python scripts/fetch.py)
const assert = require("assert");
const { PREFS_DEFAUT, filtrer, memeEquipe, basculer, etat } = require("../docs/filtre.js");
const { matchs } = require("../docs/matchs.json");
const clone = o => JSON.parse(JSON.stringify(o));

const res = filtrer(matchs, PREFS_DEFAUT);
const affiches = res.map(r => `${r.match.domicile}-${r.match.exterieur}`);
console.log(res.map(r => `${r.match.date}  ${r.match.domicile} – ${r.match.exterieur}  [${r.raison}]`).join("\n"));

// Réglages par défaut
const doit = ["Naples-Genoa", "Inter-Roma", "Arsenal-Atlético", "PSG-Bayern", "Naples-Club Brugge",
  "Liverpool-Real Madrid", "Côme-Lazio", "Milan-Naples", "France-Pays de Galles", "France-Estonie"];
const jamais = ["Juventus-Torino", "Celtic-PSV", "Marseille-PSG", "Real Madrid-Atlético"]; // L1 et Liga non suivies par défaut
doit.forEach(a => assert(affiches.includes(a), "manque " + a));
jamais.forEach(a => assert(!affiches.includes(a), "en trop " + a));

assert(memeEquipe("AC Milan", "Milan"));
assert(!memeEquipe("Inter", "Milan"));
assert(!memeEquipe("Romania", "Roma"));

// Bleus rugby désactivés
const p1 = clone(PREFS_DEFAUT); p1.france.rugby = false;
assert(!filtrer(matchs, p1).some(r => r.match.sport === "rugby"));
assert(filtrer(matchs, p1).some(r => r.match.sport === "basket"));

// Cycle d'un toucher : rien -> tous -> chocs -> rien
const p2 = clone(PREFS_DEFAUT);
assert.equal(etat(p2, "L1", "PSG"), "");
basculer(p2, "L1", "PSG"); assert.equal(etat(p2, "L1", "PSG"), "tous");
assert(filtrer(matchs, p2).some(r => r.match.domicile === "Marseille" && r.match.exterieur === "PSG"));
basculer(p2, "L1", "PSG"); assert.equal(etat(p2, "L1", "PSG"), "chocs");
assert(!filtrer(matchs, p2).some(r => r.match.exterieur === "PSG" && r.match.competition === "L1"));
basculer(p2, "L1", "Marseille"); basculer(p2, "L1", "Marseille"); // Marseille en ⚔ aussi
assert(filtrer(matchs, p2).some(r => r.match.domicile === "Marseille" && r.raison === "Choc"));
basculer(p2, "L1", "PSG"); assert.equal(etat(p2, "L1", "PSG"), "");

// Une préférence ne déborde pas sur une autre compétition
const p3 = { france: {}, competitions: { L1: { tous: ["PSG"], chocs: [] } } };
assert(!filtrer(matchs, p3).some(r => r.match.competition === "C1"));
console.log("\nOK");
