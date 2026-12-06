Projet GL02 A26, sujet B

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

## Charger un fichier vcf (EF01)
```powershell
node src/caporalCli.js charger data_SujetB
node src/caporalCli.js charger data_SujetB --strict
```
node src\caporalCli.js charger-vcf .\contacts.vcf