// Logique de filtrage, partagée entre l'app et les tests (node).
(function (racine) {
  const REGLES_DEFAUT = [
    { nom: "PSG en Ligue des champions", sport: "foot", competitions: ["C1"], equipes: ["PSG"], mode: "une" },
    { nom: "Naples", sport: "foot", competitions: [], equipes: ["Naples"], mode: "une" },
    { nom: "Chocs de Serie A", sport: "foot", competitions: ["SA"],
      equipes: ["Inter", "Milan", "Naples", "Côme", "Roma", "Lazio"], mode: "deux" },
    { nom: "Chocs de Ligue des champions", sport: "foot", competitions: ["C1"],
      equipes: ["Barcelone", "Real Madrid", "Atlético", "Bayern", "PSG", "Arsenal", "Manchester City", "Liverpool"], mode: "deux" },
    { nom: "Bleus — foot", sport: "foot", competitions: [], equipes: ["France"], mode: "une" },
    { nom: "Bleus — rugby", sport: "rugby", competitions: [], equipes: ["France"], mode: "une" },
    { nom: "Bleus — basket", sport: "basket", competitions: [], equipes: ["France"], mode: "une" },
  ];

  function norm(s) {
    return (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "")
      .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  }

  // « Milan » reconnaît « Milan » ou « AC Milan », mais pas « Inter » ni « Milanese ».
  function memeEquipe(nomMatch, nomRegle) {
    const a = norm(nomMatch), b = norm(nomRegle);
    return !!b && (a === b || (" " + a + " ").includes(" " + b + " "));
  }

  function correspond(regle, m) {
    if (regle.actif === false) return false;
    if (regle.sport && regle.sport !== "tous" && regle.sport !== m.sport) return false;
    if (regle.competitions && regle.competitions.length && !regle.competitions.includes(m.competition)) return false;
    const eq = regle.equipes || [];
    if (!eq.length) return true; // règle sans équipe = toute la compétition
    const dom = eq.some(e => memeEquipe(m.domicile, e));
    const ext = eq.some(e => memeEquipe(m.exterieur, e));
    return regle.mode === "deux" ? dom && ext : dom || ext;
  }

  function filtrer(matchs, regles) {
    const out = [];
    for (const m of matchs) {
      const ok = regles.filter(r => correspond(r, m)).map(r => r.nom);
      if (ok.length) out.push({ match: m, regles: ok });
    }
    return out;
  }

  const api = { REGLES_DEFAUT, norm, memeEquipe, correspond, filtrer };
  if (typeof module !== "undefined") module.exports = api; else racine.Filtre = api;
})(this);
