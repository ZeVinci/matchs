#!/usr/bin/env python3
"""Collecte les prochains matchs et écrit docs/matchs.json.

Sources :
  - football-data.org (si FOOTBALL_DATA_TOKEN est défini) : C1, Serie A, Ligue 1, Liga,
    Bundesliga, Premier League, Euro, Coupe du monde (matchs + équipes engagées)
  - API publique ESPN (sans clé) : les mêmes championnats + C3, Coppa, Ligue des nations,
    amicaux, qualifs Euro, Six Nations
  - data/manuel.json : matchs ajoutés à la main (basket, rugby...) + corrections de chaîne

Le filtrage selon tes préférences se fait dans l'app : ici on garde tous les matchs
des compétitions suivies. Aucune dépendance hors bibliothèque standard.

Mode test : FIXTURES_DIR=chemin lit des réponses enregistrées au lieu d'Internet.
"""
import json
import os
import re
import sys
import time
import unicodedata
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

RACINE = Path(__file__).resolve().parent.parent
DATA = RACINE / "data"
SORTIE = RACINE / "docs" / "matchs.json"
PARIS = ZoneInfo("Europe/Paris")
JOURS = int(os.environ.get("JOURS", "120"))
FIXTURES = os.environ.get("FIXTURES_DIR")

# Compétitions football-data.org (plan gratuit) -> code interne
FD_COMPETITIONS = {"CL": "C1", "SA": "SA", "FL1": "L1", "PD": "LIGA", "BL1": "BL1", "PL": "PL",
                   "EC": "EURO", "WC": "CDM"}
FD_PAUSE = 6.5  # offre gratuite : 10 requêtes par minute

# Ligues ESPN -> (sport, code interne). Les identifiants rugby ESPN sont numériques.
ESPN_LIGUES = {
    ("soccer", "uefa.champions"): ("foot", "C1"),
    ("soccer", "uefa.europa"): ("foot", "C3"),
    ("soccer", "ita.1"): ("foot", "SA"),
    ("soccer", "ita.coppa_italia"): ("foot", "COPPA"),
    ("soccer", "fra.1"): ("foot", "L1"),
    ("soccer", "esp.1"): ("foot", "LIGA"),
    ("soccer", "ger.1"): ("foot", "BL1"),
    ("soccer", "eng.1"): ("foot", "PL"),
    ("soccer", "uefa.nations"): ("foot", "LDN"),
    ("soccer", "uefa.euroq"): ("foot", "QEURO"),
    ("soccer", "fifa.friendly"): ("foot", "AMICAL"),
    ("rugby", "180659"): ("rugby", "6N"),
}

PAYS_FR = {  # noms anglais fréquents -> français (affichage)
    "Italy": "Italie", "Belgium": "Belgique", "Turkey": "Turquie", "Türkiye": "Turquie",
    "Germany": "Allemagne", "Spain": "Espagne", "England": "Angleterre", "Wales": "Pays de Galles",
    "Scotland": "Écosse", "Ireland": "Irlande", "Netherlands": "Pays-Bas", "Croatia": "Croatie",
    "Switzerland": "Suisse", "Sweden": "Suède", "Denmark": "Danemark", "Norway": "Norvège",
    "Brazil": "Brésil", "Argentina": "Argentine", "Morocco": "Maroc", "Slovenia": "Slovénie",
    "Estonia": "Estonie", "Poland": "Pologne", "Austria": "Autriche", "Czechia": "Tchéquie",
    "Greece": "Grèce", "Hungary": "Hongrie", "Serbia": "Serbie", "Ukraine": "Ukraine",
    "New Zealand": "Nouvelle-Zélande", "South Africa": "Afrique du Sud", "Australia": "Australie",
    "Japan": "Japon", "Georgia": "Géorgie", "Fiji": "Fidji",
}


def log(*a):
    print(*a, file=sys.stderr)


def norm(s):
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def charger(nom):
    return json.loads((DATA / nom).read_text(encoding="utf-8"))


EQUIPES = charger("equipes.json")
ALIAS = {
    sport: {norm(a): nom for nom, alias in table.items() for a in alias + [nom]}
    for sport, table in EQUIPES.items() if not sport.startswith("_")
}
DIFF = charger("diffuseurs.json")["competitions"]


def equipe(sport, brut):
    """Nom affiché d'une équipe (alias connu, sinon traduction pays, sinon nom brut)."""
    nom = ALIAS.get(sport, {}).get(norm(brut))
    if nom:
        return nom
    if brut in PAYS_FR:
        return PAYS_FR[brut]
    # « Genoa CFC » -> « Genoa », « Club Brugge KV » -> « Club Brugge »
    propre, avant = brut.strip(), None
    while propre != avant:  # « Bologna FC 1909 » -> « Bologna »
        avant = propre
        propre = re.sub(r"\s+(FC|CF|CFC|KV|SC|AFC|\d{4})$", "", propre)
        propre = re.sub(r"^(FC|AC|ACF|SSC|SS|AS|US|SV|VfB|VfL|TSG|RC|1\.)\s+", "", propre)
    return propre or brut


def get_json(url, headers=None, cle_fixture=None):
    if FIXTURES:
        f = Path(FIXTURES) / f"{cle_fixture}.json"
        return json.loads(f.read_text()) if f.exists() else None
    req = urllib.request.Request(url, headers={"User-Agent": "mes-matchs/1.0", **(headers or {})})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode())


EQUIPES_COMP = {}  # code compétition -> {clé normalisée: nom affiché}


def noter_equipe(comp, brut):
    if brut and DIFF.get(comp, {}).get("clubs"):
        nom = equipe("foot", brut)
        EQUIPES_COMP.setdefault(comp, {}).setdefault(norm_cle(nom), nom)


def faire_match(sport, comp, date_utc, dom, ext, source, heure_inconnue=False, note=""):
    d = DIFF.get(comp, {})
    noter_equipe(comp, dom)
    noter_equipe(comp, ext)
    return {
        "sport": sport,
        "competition": comp,
        "date": date_utc.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "heure_inconnue": heure_inconnue,
        "domicile": equipe(sport, dom),
        "exterieur": equipe(sport, ext),
        "diffuseur": d.get("diffuseur", "?"),
        "note": note or d.get("note", ""),
        "source": source,
    }


def parse_iso(s):
    return datetime.fromisoformat(s.replace("Z", "+00:00"))


# ---------- Sources ----------

def fd_get(url, token, cle_fixture):
    """Appel football-data.org en respectant le quota gratuit (10 requêtes/min)."""
    if FIXTURES:
        return get_json(url, cle_fixture=cle_fixture)
    for essai in range(2):
        time.sleep(FD_PAUSE)
        try:
            return get_json(url, {"X-Auth-Token": token})
        except Exception as e:
            if getattr(e, "code", None) == 429 and essai == 0:
                log("football-data : quota atteint, pause d'une minute")
                time.sleep(61)
                continue
            raise


def source_football_data(debut, fin):
    token = os.environ.get("FOOTBALL_DATA_TOKEN")
    if not token and not FIXTURES:
        return [], "ignorée (pas de FOOTBALL_DATA_TOKEN)"
    out, erreurs = [], []
    for code, comp in FD_COMPETITIONS.items():
        base = f"https://api.football-data.org/v4/competitions/{code}"
        # Pas de dateFrom/dateTo : l'offre gratuite plafonne la période demandée.
        # On prend tous les matchs à venir de la saison et on filtre ensuite.
        try:
            data = fd_get(f"{base}/matches?status=SCHEDULED,TIMED", token, f"fd_{code}")
        except Exception as e:  # compétition hors abonnement, quota, token invalide...
            erreurs.append(f"{code} {erreur_http(e)}")
            log(f"football-data {code}: {erreur_http(e)}")
            continue
        for m in (data or {}).get("matches", []):
            if m.get("status") in ("FINISHED", "CANCELLED", "AWARDED"):
                continue
            if not (debut <= parse_iso(m["utcDate"]) <= fin):
                continue
            dom, ext = (m.get("homeTeam") or {}).get("name"), (m.get("awayTeam") or {}).get("name")
            if not dom or not ext:  # tour à élimination pas encore tiré
                continue
            out.append(faire_match("foot", comp, parse_iso(m["utcDate"]), dom, ext, "football-data"))
        # Équipes engagées cette saison (pour les listes des Réglages)
        if DIFF.get(comp, {}).get("clubs"):
            try:
                eq = fd_get(f"{base}/teams", token, f"fd_teams_{code}")
                for t in (eq or {}).get("teams", []):
                    noter_equipe(comp, t.get("name"))
            except Exception as e:
                log(f"football-data équipes {code}: {erreur_http(e)}")
    return out, f"{len(out)} matchs" + resumer_erreurs(erreurs)


def equipes_espn():
    """Équipes de chaque championnat selon ESPN (complète football-data, ou le remplace sans token)."""
    for (sport_espn, ligue), (sport, comp) in ESPN_LIGUES.items():
        if not DIFF.get(comp, {}).get("clubs"):
            continue
        url = f"https://site.api.espn.com/apis/site/v2/sports/{sport_espn}/{ligue}/teams?limit=100"
        try:
            data = get_json(url, cle_fixture=f"espn_teams_{ligue}") or {}
            for lg in (data.get("sports") or [{}])[0].get("leagues", []):
                for t in lg.get("teams", []):
                    noter_equipe(comp, (t.get("team") or {}).get("displayName"))
        except Exception as e:
            log(f"ESPN équipes {ligue}: {erreur_http(e)}")


def erreur_http(e):
    """Message d'erreur lisible, avec le début de la réponse du serveur s'il y en a une."""
    if hasattr(e, "code"):
        try:
            corps = e.read().decode()[:160]
        except Exception:
            corps = ""
        return f"HTTP {e.code} {corps}".strip()
    return str(e)[:160]


def tranches(debut, fin, jours=7):
    d = debut
    while d < fin:
        yield d, min(d + timedelta(days=jours), fin)
        d += timedelta(days=jours + 1)


def source_espn(debut, fin):
    out, erreurs = [], []
    for (sport_espn, ligue), (sport, comp) in ESPN_LIGUES.items():
        evenements, echec = [], None
        if FIXTURES:
            data = get_json("", cle_fixture=f"espn_{ligue}")
            evenements = (data or {}).get("events", [])
        else:
            # Périodes courtes : une période de 120 jours d'un coup peut être refusée ou tronquée.
            for d1, d2 in tranches(debut, fin):
                url = (f"https://site.api.espn.com/apis/site/v2/sports/{sport_espn}/{ligue}/scoreboard"
                       f"?dates={d1:%Y%m%d}-{d2:%Y%m%d}&limit=300")
                try:
                    evenements += (get_json(url) or {}).get("events", [])
                except Exception as e:
                    echec = erreur_http(e)
        if echec and not evenements:
            erreurs.append(f"{ligue} {echec}")
            log(f"ESPN {ligue}: {echec}")
        for ev in evenements:
            etat = ((ev.get("status") or {}).get("type") or {}).get("state")
            if etat == "post":
                continue
            comps = (ev.get("competitions") or [{}])[0].get("competitors", [])
            dom = next((c for c in comps if c.get("homeAway") == "home"), None)
            ext = next((c for c in comps if c.get("homeAway") == "away"), None)
            if not dom or not ext:
                continue
            nd, ne = dom["team"].get("displayName"), ext["team"].get("displayName")
            if not nd or not ne or "TBD" in (nd + ne):
                continue
            out.append(faire_match(sport, comp, parse_iso(ev["date"]), nd, ne, "espn"))
    return out, f"{len(out)} matchs" + resumer_erreurs(erreurs)


def resumer_erreurs(erreurs):
    """Regroupe les ligues qui ont échoué avec le même message."""
    if not erreurs:
        return ""
    par_msg = {}
    for e in erreurs:
        ligue, _, msg = e.partition(" ")
        par_msg.setdefault(msg, []).append(ligue)
    return ", échecs : " + " ; ".join(f"{', '.join(l)} → {m}" for m, l in par_msg.items())


def source_manuel():
    data = charger("manuel.json")
    out = []
    for m in data.get("matchs", []):
        local = datetime.fromisoformat(m["date"]).replace(tzinfo=PARIS)
        mm = faire_match(m["sport"], m["competition"], local, m["domicile"], m["exterieur"],
                         "manuel", m.get("heure_inconnue", False), m.get("note", ""))
        if m.get("diffuseur"):
            mm["diffuseur"] = m["diffuseur"]
        out.append(mm)
    return out, data.get("corrections", [])


# ---------- Assemblage ----------

def jour_paris(m):
    return parse_iso(m["date"]).astimezone(PARIS).strftime("%Y-%m-%d")


MOTS_VIDES = {"fc", "cf", "ac", "as", "ss", "ssc", "afc", "sc", "bc", "club", "de", "calcio"}


def norm_cle(nom):
    """Nom réduit pour repérer un même match venant de deux sources (« Juventus FC » = « Juventus »)."""
    return " ".join(t for t in norm(nom).split() if t not in MOTS_VIDES and not t.isdigit())


def cle(m):
    return (m["sport"], jour_paris(m), norm_cle(m["domicile"]), norm_cle(m["exterieur"]))


def main():
    maintenant = datetime.now(timezone.utc)
    debut, fin = maintenant - timedelta(days=1), maintenant + timedelta(days=JOURS)

    statuts = {}
    tous = []
    # Ordre = priorité en cas de doublon (le manuel gagne, puis football-data, puis ESPN)
    manuels, corrections = source_manuel()
    statuts["manuel"] = f"{len(manuels)} matchs"
    fd, statuts["football-data"] = source_football_data(debut, fin)
    espn, statuts["espn"] = source_espn(debut, fin)
    equipes_espn()
    tous = manuels + fd + espn

    vus, matchs = set(), []
    for m in tous:
        k = cle(m)
        if k in vus:
            continue
        vus.add(k)
        # Garder les matchs pas encore terminés (marge de 3 h ; journée entière si heure inconnue)
        d = parse_iso(m["date"])
        limite = maintenant - (timedelta(hours=24) if m["heure_inconnue"] else timedelta(hours=3))
        if limite <= d <= fin:
            matchs.append(m)

    for c in corrections:
        k = (norm(c["domicile"]), norm(c["exterieur"]), c["date"])
        for m in matchs:
            if (norm(m["domicile"]), norm(m["exterieur"]), jour_paris(m)) == k:
                m["diffuseur"] = c.get("diffuseur", m["diffuseur"])
                m["note"] = c.get("note", m["note"])

    matchs.sort(key=lambda m: m["date"])
    for i, m in enumerate(matchs):
        m["id"] = f"{m['sport']}-{jour_paris(m)}-{norm(m['domicile'])}-{norm(m['exterieur'])}".replace(" ", "_")

    resultat = {
        "genere": maintenant.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "sources": statuts,
        "competitions": {
            k: {"nom": v["nom"], "sport": v["sport"], "clubs": bool(v.get("clubs")),
                "equipes": sorted(EQUIPES_COMP.get(k, {}).values(), key=norm)}
            for k, v in DIFF.items()},
        "matchs": matchs,
    }
    SORTIE.parent.mkdir(parents=True, exist_ok=True)
    SORTIE.write_text(json.dumps(resultat, ensure_ascii=False, indent=1), encoding="utf-8")
    log(f"{len(matchs)} matchs écrits dans {SORTIE.relative_to(RACINE)} — {statuts}")

    # Résumé lisible sur la page du workflow (onglet Actions)
    resume = os.environ.get("GITHUB_STEP_SUMMARY")
    if resume:
        with open(resume, "a", encoding="utf-8") as f:
            f.write("### Sources\n" + "".join(f"- **{k}** : {v}\n" for k, v in statuts.items()))
            f.write(f"\n{len(matchs)} matchs au total\n")

    if not fd and not espn and not FIXTURES:
        log("ATTENTION : aucune source automatique n'a répondu")
        # On publie quand même les matchs manuels, mais le workflow passe en rouge pour le signaler
        Path(os.environ.get("GITHUB_ENV", "/dev/null")).open("a").write("COLLECTE_KO=1\n")


if __name__ == "__main__":
    main()
