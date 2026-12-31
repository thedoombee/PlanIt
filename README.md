# PlanIt

Une revue annuelle de projets et d'objectifs mesurables : on pose un cap, on suit des chiffres, on note ses check-ins.

Interface en français, éditoriale et minimaliste — papier, encre, accent lime. Les motifs visuels s'inspirent des cinq références fournies (mosaïque de héros, collage presse, tracklist, cartes illustrées, bandes à déplier), réinterprétés avec le contenu de l'app. Les images sources sont conservées dans `reference/`.

## Lancer le projet

```bash
npm install
npm run dev
```

- Application : http://localhost:5173 (Vite, proxy `/api` vers le serveur)
- API : http://localhost:8787

Les deux ports sont stricts : si l'un est déjà occupé, le démarrage s'arrête avec un message explicite plutôt que de tourner sur un port différent. Dans ce cas, une autre instance de PlanIt tourne déjà : ferme-la avant de relancer.

En production :

```bash
npm run build
npm start
```

L'app et l'API sont alors servies sur http://localhost:8787.

## Ce que l'app sait faire

- **Revue** (`/`) : héros avec le projet et l'objectif à surveiller, bandes de projets à déplier, liste d'objectifs à cocher pour ouvrir le panneau de suivi, aperçu du rythme mensuel et collage éditorial de fin d'année.
- **Projets** (`/projets`) : cartes illustrées par catégorie, filtres par statut, création et édition d'un projet (titre, description, catégorie, statut, année).
- **Détail projet** (`/projets/:id`) : chiffres clés, objectifs, journal des derniers check-ins, suppression complète (objectifs et journal inclus) avec confirmation.
- **Objectifs** (`/objectifs`) : tous les objectifs de l'année, filtres par projet et par statut (en cours, échéance proche, en retard, terminés).
- **Rythme** (`/rythme`) : progression moyenne mois par mois, check-ins par mois, carte d'activité jour par jour, avancement par projet et journal récent.
- **Suivi** : chaque objectif se mesure en nombre, en pourcentage ou en case à cocher. Un check-in enregistre une valeur, une date et une note ; l'historique et les écarts sont conservés. Un sélecteur d'année dans l'en-tête filtre les vues.

## Données

Tout est stocké dans `server/data/db.json` (créé au premier lancement avec un jeu de démonstration : 4 projets, 13 objectifs, 45 check-ins répartis sur l'année). Supprime le fichier puis relance le serveur pour repartir des données de démo.

## Stack et structure

- Front : React 19, TypeScript, Vite, React Router. Styles dans `src/styles/` (jetons et base, héros, composants, pages, responsive).
- Back : Node.js, Express 4, persistance JSON. Toutes les routes de mutation renvoient l'état complet, que le client remplace.
- `src/components/` : `Layout`, `Hero`, `ProjectStrips`, `TrackList` (lignes d'objectifs + formulaire de check-in), `EditorialSpread`, `TrendChart`, `Heatmap`, `ArtDraw`, `ProjectDialog`, `ObjectiveDialog`, `Modal`.
- `src/pages/` : `Dashboard`, `Projects`, `ProjectDetail`, `Objectives`, `Bilan`.
- `src/lib.ts` : calculs de progression, statuts, séries mensuelles, carte d'activité.
