// Logique de filtrage, partagée entre l'app et les tests (node).
//
// Préférences :
//   france : { foot, rugby, basket }         -> matchs de l'équipe de France à suivre
//   competitions : { C1: { tous: [...], chocs: [...] }, SA: {...}, ... }
//     tous  = équipes dont on suit tous les matchs dans cette compétition
//     chocs = équipes dont on suit les matchs quand elles affrontent une autre équipe « chocs »
(function (racine) {
  const PREFS_DEFAUT = {
    france: { foot: true, rugby: true, basket: true },
    competitions: {
      C1: { tous: ["PSG", "Naples"],
            chocs: ["Barcelone", "Real Madrid", "Atlético", "Bayern", "Arsenal", "Manchester City", "Liverpool"] },
      SA: { tous: ["Naples"], chocs: ["Inter", "Milan", "Côme", "Roma", "Lazio"] },
      COPPA: { tous: ["Naples"], chocs: [] },
      C3: { tous: ["Naples"], chocs: [] },
    },
  };

  function norm(s) {
    return (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "")
      .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  }

  // « Milan » reconnaît « Milan » ou « AC Milan », mais pas « Inter » ni « Milanese ».
  function memeEquipe(nomMatch, nomPref) {
    const a = norm(nomMatch), b = norm(nomPref);
    return !!b && (a === b || (" " + a + " ").includes(" " + b + " "));
  }
  const dans = (liste, nom) => (liste || []).some(e => memeEquipe(nom, e));

  // Renvoie la raison pour laquelle le match est retenu, ou null.
  function raison(m, prefs) {
    if (m.domicile === "France" || m.exterieur === "France") {
      return prefs.france?.[m.sport] ? "Bleus" : null;
    }
    const c = prefs.competitions?.[m.competition];
    if (!c) return null;
    const fan = [m.domicile, m.exterieur].find(e => dans(c.tous, e));
    if (fan) return "★ " + fan;
    if (dans(c.chocs, m.domicile) && dans(c.chocs, m.exterieur)) return "Choc";
    return null;
  }

  function filtrer(matchs, prefs) {
    const out = [];
    for (const m of matchs) {
      const r = raison(m, prefs);
      if (r) out.push({ match: m, raison: r });
    }
    return out;
  }

  // État d'une équipe dans une compétition : "tous", "chocs" ou ""
  function etat(prefs, comp, equipe) {
    const c = prefs.competitions?.[comp] || {};
    if ((c.tous || []).includes(equipe)) return "tous";
    if ((c.chocs || []).includes(equipe)) return "chocs";
    return "";
  }

  // Un toucher fait tourner : rien -> ★ tous -> ⚔ chocs -> rien
  function basculer(prefs, comp, equipe) {
    const c = (prefs.competitions ||= {})[comp] ||= { tous: [], chocs: [] };
    c.tous ||= []; c.chocs ||= [];
    const e = etat(prefs, comp, equipe);
    c.tous = c.tous.filter(x => x !== equipe);
    c.chocs = c.chocs.filter(x => x !== equipe);
    if (e === "") c.tous.push(equipe);
    else if (e === "tous") c.chocs.push(equipe);
    return prefs;
  }

  const api = { PREFS_DEFAUT, norm, memeEquipe, raison, filtrer, etat, basculer };
  if (typeof module !== "undefined") module.exports = api; else racine.Filtre = api;
})(this);
