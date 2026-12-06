# SyncProspect — EF08 et EF09

Cette version conserve la structure du projet commencé : `src/core`, `src/cli`, `src/index.js`, `package.json` et les dépendances Vega/Vega-Lite.

## Installation

Depuis le dossier du projet :

```bash
npm install
```

## EF08 — Vue d'ensemble par secteur

```bash
node src/index.js vue-secteurs data_SujetB --sortie vue.html --date-ref 03/11/2026
```

Pour produire un SVG : remplacer `vue.html` par `vue.svg`.

## EF09 — Chronologie des contacts

```bash
node src/index.js chronologie data_SujetB --prospect "Exemple Dana" --sortie chrono.html
```

Autres exemples :

```bash
node src/index.js chronologie data_SujetB --entreprise "Entreprise Exemple B" --sortie entreprise-exemple.svg
node src/index.js chronologie data_SujetB --prospect "Exemple Benoit" --prospect "Exemple Grace" --depuis 01/01/2023 --sortie contacts.html
```

## Tests

```bash
npm test
```

Le dossier `data_SujetB` inclus permet de tester l'application immédiatement. Les commandes ne modifient jamais les fichiers `.bp`. Ajoutez `--forcer` pour remplacer un graphique existant.
