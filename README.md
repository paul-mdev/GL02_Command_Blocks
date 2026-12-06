### Projet GL02 A26, sujet B

Développeurs : Équipe Command Blocks
Clients : Équipe CR7

## Lancer une commande

```powershell
npm exec -- syncprospect
```
ou
```powershell
node src/caporalCli.js
```

## Charger une base BP (EF01)
```powershell
node src/caporalCli.js charger data_SujetB
node src/caporalCli.js charger data_SujetB --strict
```

## Charger un fichier vcf (EF02)
```powershell
node src/caporalCli.js charger data_SujetB
node src/caporalCli.js charger data_SujetB --strict
```
node src\caporalCli.js charger-vcf .\contacts.vcf
## Vérifier les doublons
```powershell
node src/caporalCli.js duplicates data_SujetB
```
Donne les groupes de doublons: ceux d'une même personne, et ceux d'une même entreprise
```powershell
-s ou --show
```
Pour afficher les prospects
## EF07 — Coordination des sollicitations

```bash
node src/caporalCli.js coordination data_SujetB
node src/caporalCli.js coordination data_SujetB --fenetre 30
```

## EF08 — Vue des secteurs

```bash
node src/caporalCli.js vue-secteurs data_SujetB --sortie secteurs.html --date-ref 03/11/2026
```

## EF09 — Chronologie des contacts

```bash
node src/caporalCli.js chronologie data_SujetB --prospect "Nom Prénom" --sortie chronologie.html
node src/caporalCli.js chronologie data_SujetB --entreprise "Entreprise" --sortie entreprise.svg
```

Les sorties graphiques `.html` et `.svg` ne remplacent jamais un fichier existant sans l’option `--forcer`. Les fonctionnalités EF07–EF09 réutilisent le parseur BP commun de `src/parser` et ne modifient pas les fichiers de données.
