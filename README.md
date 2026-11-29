# Mes matchs

Petite PWA perso : les prochains matchs qui m'intéressent et la chaîne française qui les diffuse.

## Comment ça marche

```
GitHub Actions (3×/jour, ~2 min)                       GitHub Pages
scripts/fetch.py ──► docs/matchs.json ──────►  docs/ (PWA)
  ├─ football-data.org (C1, Serie A…)            └─ filtre selon tes règles,
  ├─ ESPN (C3, Coppa, Ligue des nations,            enregistrées sur le téléphone
  │        amicaux, Six Nations…)
  └─ data/manuel.json (basket, rugby, corrections)
```

- **Chaîne** : `data/diffuseurs.json` donne le diffuseur par défaut de chaque compétition (les droits sont exclusifs). Pour un match précis, ajoute une ligne dans `corrections` de `data/manuel.json`.
- **Préférences** : onglet *Réglages* de l'app.
  - *Équipe de France* : foot, rugby, basket à cocher.
  - *Clubs* : pour chaque compétition (C1, Serie A, Ligue 1, Liga, Bundesliga, Premier League, Ligue Europa, Coupe d'Italie), la liste des équipes engagées. Un toucher fait tourner : ★ tous ses matchs → ⚔ chocs (match entre deux équipes ⚔) → rien.
  - *Exporter/Importer* pour copier les réglages d'un appareil à l'autre.
- **Équipes non reconnues** : ajoute les variantes de nom dans `data/equipes.json`.

## Installation

1. Crée un dépôt GitHub (public, ou privé si ton offre permet Pages en privé) et pousse ce dossier.
2. Crée un token gratuit sur <https://www.football-data.org/client/register>, puis
   *Settings → Secrets and variables → Actions → New repository secret* : `FOOTBALL_DATA_TOKEN`.
   (Facultatif : sans token, l'app fonctionne avec ESPN seul.)
3. *Settings → Pages* : *Deploy from a branch*, branche `main`, dossier `/docs`.
4. *Actions → Mise à jour des matchs → Run workflow* pour la première collecte.
5. Ouvre `https://<ton-pseudo>.github.io/<dépôt>/` sur le Fairphone → menu ⋮ → *Ajouter à l'écran d'accueil*.

## Test en local

```bash
FIXTURES_DIR=tests/fixtures python scripts/fetch.py   # données simulées
node tests/test_filtre.js
python -m http.server -d docs 8000
```

## Plus tard

- Chaîne exacte (Canal+ Foot / Canal+ Sport 360…) en lisant un programme TV quelques jours avant.
- Écran de verrouillage : `matchs.json` est public, un widget Android (ou l'app Trajets) peut le lire.

## Agenda Outlook

À chaque collecte, l'Action génère aussi `docs/mes-matchs.ics`, filtré avec les réglages de `data/prefs.json`
(colle dans ce fichier le texte obtenu avec *Exporter* dans l'app ; sans lui, ce sont les réglages par défaut).

Outlook (web ou nouvelle appli) : *Calendrier → Ajouter un calendrier → S'abonner à partir du web*,
puis colle `https://<ton-pseudo>.github.io/<dépôt>/mes-matchs.ics` (bouton *Copier* dans les Réglages).
Outlook rafraîchit les calendriers abonnés lui-même, avec quelques heures de décalage.
