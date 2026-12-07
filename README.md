# Projet GL02 A26 — Sujet B

Développeurs : Équipe Command Blocks  
Client : Équipe CR7

## Lancer une commande

```powershell
npm exec -- syncprospect
```

Ou directement :

```powershell
node src/caporalCli.js
```

## Charger une base BP (EF01)

```powershell
node src/caporalCli.js charger .\data_SujetB
node src/caporalCli.js charger .\data_SujetB --strict
```

## Charger un fichier VCF (EF02)

```powershell
node src/caporalCli.js charger-vcf .\contacts.vcf
```

## Exporter une base BP (EF05)

```powershell
node src/caporalCli.js exporter-bp .\base-bp --sortie .\prospects.bp
node src/caporalCli.js exporter-bp .\base-bp --sortie .\prospects.bp --domaine "Nom du domaine" --forcer
```

`BASE` peut être un fichier BP ou un dossier. Le fichier de sortie ne doit pas déjà exister, sauf avec `--forcer`. L’export est relu par le parseur BP; s’il contient une anomalie, notamment A04 pour un doublon, il échoue avec E11.

## Exporter des prospects au format VCF (EF06)

```powershell
node src/caporalCli.js exporter-vcf .\data_SujetB --domaine "Portiques de sécurité" --sortie .\contacts.vcf
node src/caporalCli.js exporter-vcf .\data_SujetB --domaine "Portiques de sécurité" --domaine "Comptabilité et gestion" --sortie .\contacts.vcf --forcer
```

Au moins un domaine est requis. Les prospects équivalents des domaines sélectionnés sont réunis dans une carte, avec les coordonnées les plus récentes, l’historique combiné et toutes les catégories concernées. Le fichier existant est conservé sans `--forcer`.

## EF03 - Vérifier les doublons
```powershell
node src/caporalCli.js duplicates data_SujetB
```
Donne les groupes de doublons: ceux d'une même personne, et ceux d'une même entreprise. Le prospect le plus à jour est donné selon les dates en remarques. Si aucun prospect n'est à jour (pas de dates) la valeur renvoyée est -1
```powershell
-s ou --show
```
Pour afficher les prospects

## EF04 - Suppression des doublons
```powershell
-d ou --delete
```
Pour entrer dans le mode suppression des doublons
```powershell
--auto
```
Pour conserver automatiquement le prospect le plus à jour
```powershell
--simulation
```
Pour afficher ce que le mode de suppression ferait sans rien effectuer sur les fichiers

En dehors du mode automatique, le programme affiche les fiches et demande en console de faire un choix. Cette fonction entre en contradiction avec ENF02 mais le choix a été fait de respecter EF04 dans ce cas.

## EF07 — Coordination des sollicitations

```powershell
node src/caporalCli.js coordination .\data_SujetB
node src/caporalCli.js coordination .\data_SujetB --fenetre 30
```

## EF08 — Vue des secteurs

```powershell
node src/caporalCli.js vue-secteurs .\data_SujetB --sortie .\secteurs.html --date-ref 03/11/2026
```

## EF09 — Chronologie des contacts

```powershell
node src/caporalCli.js chronologie .\data_SujetB --prospect "Nom Prénom" --sortie .\chronologie.html
node src/caporalCli.js chronologie .\data_SujetB --entreprise "Entreprise" --sortie .\entreprise.svg
```

Les sorties graphiques `.html` et `.svg` ne remplacent jamais un fichier existant sans l’option `--forcer`. EF07–EF09 réutilisent le parseur BP commun et ne modifient pas les fichiers de données.
