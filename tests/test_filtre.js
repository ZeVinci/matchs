// node tests/test_filtre.js  (après FIXTURES_DIR=tests/fixtures python scripts/fetch.py)
const assert = require("assert");
const { REGLES_DEFAUT, filtrer, memeEquipe } = require("../docs/filtre.js");
const { matchs } = require("../docs/matchs.json");

const res = filtrer(matchs, REGLES_DEFAUT);
const affiches = res.map(r => `${r.match.domicile}-${r.match.exterieur}`);
console.log(res.map(r => `${r.match.date}  ${r.match.domicile} – ${r.match.exterieur}  [${r.regles.join(", ")}]`).join("\n"));

const doit = ["Naples-Genoa", "Inter-Roma", "Arsenal-Atlético", "PSG-Bayern", "Naples-Club Brugge",
  "Liverpool-Real Madrid", "Côme-Lazio", "Milan-Naples", "France-Pays de Galles", "France-Estonie"];
const jamais = ["Juventus-Torino", "Celtic-PSV"];
doit.forEach(a => assert(affiches.includes(a), "manque " + a));
jamais.forEach(a => assert(!affiches.includes(a), "en trop " + a));

assert(memeEquipe("AC Milan", "Milan"));
assert(!memeEquipe("Inter", "Milan"));
assert(!memeEquipe("Romania", "Roma"));

// Règle désactivée
const sansNaples = REGLES_DEFAUT.map(r => r.nom === "Naples" ? { ...r, actif: false } : r);
assert(!filtrer(matchs, sansNaples).some(r => r.match.domicile === "Naples" && r.match.exterieur === "Genoa"));
console.log("\nOK");
