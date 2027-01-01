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

Variables d'environnement utiles côté serveur : `PORT` (8787 par défaut) et `PLANIT_DB` (chemin d'un autre fichier de données, pour tester sans toucher à `server/data/db.json`).

En production :

```bash
npm run build
npm start
```

L'app et l'API sont alors servies sur http://localhost:8787.

## Tests

```bash
npm test
```

La suite (`tests/api.test.mjs`, lancée par le lanceur intégré de Node, sans dépendance supplémentaire) démarre une instance isolée du serveur sur un port libre avec une base temporaire (`PLANIT_DB`) : elle ne touche ni à `server/data/db.json` ni à une instance `npm run dev` déjà lancée. Elle couvre les projets, les objectifs, les check-ins, la suppression en cascade et l'export/import.

## Ce que l'app sait faire

- **Revue** (`/`) : héros avec le projet et l'objectif à surveiller, bandes de projets à déplier, liste d'objectifs à cocher pour ouvrir le panneau de suivi, aperçu du rythme mensuel et collage éditorial de fin d'année.
- **Projets** (`/projets`) : cartes illustrées par catégorie, recherche (titre, description, catégorie, année), filtres par statut, création et édition d'un projet (titre, description, catégorie, statut, année entre 2000 et 2100).
- **Détail projet** (`/projets/:id`) : chiffres clés, objectifs, journal des derniers check-ins, suppression complète (objectifs et journal inclus) avec confirmation, et **reconduction** vers une autre année (copie du projet et de ses objectifs, remis au point de départ, échéances décalées, sans les check-ins). À l'ouverture d'un projet, l'année de l'en-tête s'aligne sur celle du projet.
- **Objectifs** (`/objectifs`) : tous les objectifs de l'année, recherche (titre, description, projet), filtres par projet et par statut (en cours, échéance proche, en retard, terminés), et tri par priorité, échéance, progression ou ordre alphabétique. La recherche ignore les accents et la casse, et chaque mot doit correspondre. Un nouvel objectif ne propose que les projets de l'année affichée ; si l'année n'a encore aucun projet, l'écran invite à en créer un d'abord.
- **Rythme** (`/rythme`) : progression moyenne mois par mois (un objectif ajouté après coup à une année passée est compté depuis janvier), check-ins par mois, carte d'activité jour par jour, avancement par projet et journal récent.
- **Suivi** : chaque objectif se mesure en nombre (à la hausse ou à la baisse : une cible inférieure au départ est acceptée), en pourcentage ou en case à cocher. Un check-in enregistre une valeur, une date et une note ; l'historique et les écarts sont conservés, et un écart qui rapproche de la cible reste signalé en vert même quand l'objectif descend. Le journal suit l'ordre des dates, y compris pour un check-in antidaté : les écarts, la valeur actuelle et la complétion sont recalculés chronologiquement. Un check-in peut être modifié depuis l'historique (crayon : valeur, date et note) ou supprimé (avec confirmation) : la valeur actuelle de l'objectif, sa complétion et les écarts des check-ins suivants sont recalculés. Un sélecteur d'année dans l'en-tête filtre les vues.

## Données

Tout est stocké dans `server/data/db.json` (créé au premier lancement avec un jeu de démonstration : 4 projets, 13 objectifs, 45 check-ins répartis sur l'année). Supprime le fichier puis relance le serveur pour repartir des données de démo.

## Sauvegarde

Le pied de page de chaque écran propose deux actions :

- **Exporter mes données** : télécharge `planit-sauvegarde-AAAA-MM-JJ.json` (`GET /api/export`).
- **Importer une sauvegarde** : demande confirmation, puis remplace tout le contenu par le fichier choisi (`POST /api/import`). Le serveur valide la structure et les liens entre projets, objectifs et check-ins ; si le fichier est invalide, un message explique pourquoi et les données existantes ne sont pas touchées. Limites : 100 projets, 500 objectifs, 5 000 check-ins, 1 Mo.

## Stack et structure

- Front : React 19, TypeScript, Vite, React Router. Styles dans `src/styles/` (jetons et base, héros, composants, pages, responsive).
- Back : Node.js, Express 4, persistance JSON. Toutes les routes de mutation renvoient l'état complet, que le client remplace.
- `src/components/` : `Layout`, `Hero`, `ProjectStrips`, `TrackList` (lignes d'objectifs + formulaire de check-in), `EditorialSpread`, `TrendChart`, `Heatmap`, `ArtDraw`, `ProjectDialog`, `ObjectiveDialog`, `Modal`.
- `src/pages/` : `Dashboard`, `Projects`, `ProjectDetail`, `Objectives`, `Bilan`.
- `src/lib.ts` : calculs de progression, statuts, séries mensuelles, carte d'activité.
