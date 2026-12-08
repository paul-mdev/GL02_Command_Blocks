# SyncProspect — Projet GL02 A26, sujet B

SyncProspect est une interface en ligne de commande Node.js qui fait le lien entre les bases de prospects BaseProspect (`.bp`) et les contacts vCard (`.vcf`) de RegistreTPE. Elle permet de charger, valider, analyser et exporter ces données, ainsi que de coordonner et visualiser les sollicitations commerciales.
Développeurs : Équipe Command Blocks  
Client : Équipe CR7

## Installation et aide

Installer Node.js version LTS 20 ou supérieure
https://nodejs.org/en/download

À la racine du projet, installer les dépendances :

```powershell
npm i
```

Afficher l’aide générale et l’aide des commandes principales :

```powershell
node src/caporalCli.js --help
node src/caporalCli.js help charger
node src/caporalCli.js help exporter-bp
```

Lancement d'une commande :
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

## Importer un carnet vCard dans une base (EF02)

```powershell
node src/caporalCli.js importer .\contacts.vcf --base .\data_SujetB --commercial "NOM"
node src/caporalCli.js importer .\contacts.vcf --base .\data_SujetB --commercial "NOM" --domaine "Portiques de sécurité" --auto
node src/caporalCli.js importer .\contacts.vcf --base .\data_SujetB --commercial "NOM" --simulation
```

Les domaines reconnus dans `CATEGORIES` sont utilisés en priorité. `--domaine`
sert de domaine par défaut si aucune catégorie du contact ne correspond à la
base. Sans `--auto`, chaque doublon demande quelle fiche conserver. Les
remarques sont fusionnées; les fichiers modifiés sont sauvegardés avant leur
réécriture et l’import est ajouté au journal de la base. `--simulation` affiche
les ajouts, fusions et rejets sans modifier la base ni le journal.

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
node src/caporalCli.js doublons .\data_SujetB
node src/caporalCli.js doublons .\data_SujetB --domaine "Portiques de sécurité"
```
La cible peut être un dossier ou un fichier. Avec `--domaine`, on peut spécifier un ou plusieurs domaines à analyser, en répétant l'option.\
Donne les groupes de doublons: ceux d'une même personne, et ceux d'une même entreprise. Le prospect le plus à jour est donné selon les dates en remarques. Si aucun prospect n'est à jour (pas de dates) la valeur renvoyée est -1
`-s` ou `--show` pour afficher les prospects

## EF04 - Suppression des doublons
On utilise aussi la fonction resoudre:
```powershell
node src/caporalCli.js resoudre .\data_SujetB --simulation
node src/caporalCli.js resoudre .\data_SujetB --domaine "Portiques de sécurité" --auto --simulation
```
La cible peut être un dossier ou un fichier. Avec `--domaine`, on peut spécifier un ou plusieurs domaines à analyser, en répétant l'option.\
On ne peut supprimer que les doublons de personnes et pas d'entreprises. L'information du doublon d'entreprise est quand même donnée par la commande doublons.\
L'option `--auto`sert à effectuer la suppression automatiquement selon le prospect le plus à jour\
Pour entrer en mode simulation ajouter l'option `--simulation`, pour afficher ce que le mode de suppression ferait sans rien effectuer sur les fichiers\
Dans l'impossibilité de faire un tableau avec le logger, le choix a été fait d'afficher les prospects en ligne quand on est pas en mode automatique.\
En dehors du mode automatique, le programme affiche les fiches et demande en console de faire un choix. Cette fonction entre en contradiction avec ENF02 mais le choix a été fait de respecter EF04 dans ce cas.\
Exemple d'option:\
`--domaine 'Boissons et fontaine à eau' --auto --simulation` pour simuler une suppression automatique uniquement dans le domaine 'Boissons et fontaine à eau'.\
Étant donné le conflit entre la description rapide et détaillée de EF04, nous avons décidé de ne jamais perdre les remarques et donc de les concaténer à chaque suppression.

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

## EF10 — Journal des imports

Depuis la racine du projet, affichez le bilan des imports par commercial.

```powershell
node src/caporalCli.js journal-imports
```

La commande lit `BASE/journal_imports.txt` et affiche, pour chaque commercial,
le nombre de dépôts, le total des candidats, les nombres de contacts ajoutés,
fusionnés et rejetés, ainsi que la date du dernier dépôt.

Chaque dépôt occupe une ligne de sept champs séparés par des points-virgules.

```text
AAAA-MM-JJTHH:mm:ss;commercial;fichier;nbCandidats;nbAjoutes;nbFusionnes;nbRejetes
2024-06-10T14:30:00;Durand;contacts_durand.vcf;91;48;31;12
```

Le nombre de candidats doit être égal à la somme des contacts ajoutés,
fusionnés et rejetés. Les lignes vides sont ignorées. Les lignes invalides
sont écartées du calcul et signalées par `A07` avec leur numéro de ligne.
Si le journal est introuvable, la commande signale `E01`.

"Filtre facultatif écrit trop vaguement pour être implementé"



## Tests

### Lancer les tests automatisés

```powershell
npm test
```

### Afficher l'aide des commandes

```powershell
node src/index.js --help
```

### Tester EF08 – Vue par secteurs

Générer une visualisation HTML :

```powershell
node src/index.js vue-secteurs data_SujetB --sortie vue-secteurs.html
```

Générer une visualisation SVG :

```powershell
node src/index.js vue-secteurs data_SujetB --sortie vue-secteurs.svg
```

### Tester EF09 – Chronologie des contacts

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
