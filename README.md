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

## Vérifier les doublons
```powershell
node src/caporalCli.js duplicates data_SujetB
```
Donne les groupes de doublons: ceux d'une même personne, et ceux d'une même entreprise
```powershell
-s ou --show
```
Pour afficher les prospects