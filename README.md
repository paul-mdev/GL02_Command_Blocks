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
node src/caporalCli.js duplicates <fichier>
```
Donne les groupes de doublons: ceux d'une même personne, et ceux d'une même entreprise. Le prospect le plus à jour est donné selon les dates en remarques. Si aucun prospect n'est à jour (pas de dates) la valeur renvoyée est -1
`-s` ou `--show` pour afficher les prospects

## EF04 - Suppression des doublons
On utilise aussi la fonction duplicates:
```powershell
node src/caporalCli.js duplicates <fichier>
```
### Pour entrer dans le mode suppression des doublons:
Ajouter l'option `-d`ou `--delete`.\
L'option `--auto`sert à effectuer la suppression automatiquement selon le prospect le plus à jour\
Pour entrer en mode simulation ajouter l'option `--simulation`, pour afficher ce que le mode de suppression ferait sans rien effectuer sur les fichiers\
En dehors du mode automatique, le programme affiche les fiches et demande en console de faire un choix. Cette fonction entre en contradiction avec ENF02 mais le choix a été fait de respecter EF04 dans ce cas.\
Exemple d'option:\
`-d --auto --simulation` pour simuler une suppression automatique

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



## Tests

### 1. Installer les dépendances

```powershell
npm install
```

### 2. Lancer les tests automatisés

```powershell
npm test
```

### 3. Afficher l'aide des commandes

```powershell
node src/index.js --help
```

### 4. Tester EF08 – Vue par secteurs

Générer une visualisation HTML :

```powershell
node src/index.js vue-secteurs data_SujetB --sortie vue-secteurs.html
```

Générer une visualisation SVG :

```powershell
node src/index.js vue-secteurs data_SujetB --sortie vue-secteurs.svg
```

### 5. Tester EF09 – Chronologie des contacts

Générer la chronologie d'un prospect :

```powershell
node src/index.js chronologie data_SujetB --prospect "Frederic Duchemin" --sortie chronologie.html
```

Filtrer les contacts par période :

```powershell
node src/index.js chronologie data_SujetB --prospect "Frederic Duchemin" --depuis 13/09/2024 --jusqua 30/09/2024 --sortie chronologie.html
```

Générer une version SVG :

```powershell
node src/index.js chronologie data_SujetB --prospect "Frederic Duchemin" --sortie chronologie.svg
```

**Remarque :** ajouter `--forcer` à une commande pour remplacer un fichier de sortie qui existe déjà.

