const fs = require('fs'); // Import des fonctions de node avec fs
const VpfParser = require('./src/parser/VpfParser.js'); // On récupère le VpfParser
const readline = require('node:readline/promises');
const DATE_REGEX = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})/;

async function ask(question) {              // Base pour poser une question à l'utilisateur
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await rl.question(question)).trim();
  } finally {
    rl.close(); // sans ça, le programme reste bloqué à attendre
  }
}

async function confirm(question) {          // Pose une question en oui ou non, renvoie true ou false
  while (true) {
    const answer = (await ask(question + ' (o/n) ')).toLowerCase();
    if (answer === 'o' || answer === 'oui') return true;
    if (answer === 'n' || answer === 'non') return false;
    console.log('Répondez par oui ou non || o/n');
  }
}

function isduplicate(a, b){             // Prend deux prospects et compare chaque élément sauf remarque
        if(a.name === b.name
      && a.firstName === b.firstName
      && a.company === b.company
      && a.role === b.role
      && a.email === b.email
      && a.phone1 === b.phone1
      && a.phone2 === b.phone2){
        return true
      }else{                                        //renvoie true si c'est un doublon
        return false
      }
}

function checkAllduplicates(data){                  // Vérifie en croisant tous les prospects si il y a des doublons
    let dup = [];
    for (let i = 0; i < data.length; i++) {                  
        for (let j = i + 1; j < data.length; j++) {
            if (isduplicate(data[i], data[j])) {
                if (!dup.includes(i)){dup.push(i)}
                if (!dup.includes(j)){dup.push(j)}
            }
        }
    }
    return dup;
}

function organize_duplicates(dup_id, data){         // On veut ranger la liste duplicates_id pour avoir des sous-listes de même prospects
        let index = 0;
        let duplicates = [];
        for (let i=0; i < dup_id.length; i++){
            if(!duplicates.flat(Infinity).includes(dup_id[i])){
                duplicates.push([]);
                for (let j=i+1; j < dup_id.length; j++){
                    if(isduplicate(data[dup_id[i]], data[dup_id[j]])){
                        if(!duplicates.flat(Infinity).includes(dup_id[i])){
                            duplicates[index].push(dup_id[i]);
                        }
                        if(!duplicates.flat(Infinity).includes(dup_id[j])){
                            duplicates[index].push(dup_id[j]);
                        }
                    }
                }
                index = index + 1;
            }
        }
        return duplicates;
    }

async function ShowDuplicates(data, dup, num) {        // Tout ce qu'il faut faire pour chaque groupe de doublon
    let toShow = [];
    for (let i=0; i < dup.length; i++){
        toShow.push(dup[i]);
    }
    console.log('\n\nDoublons '+num+'\nPositions : ', toShow);

    console.log('Nom : ' + data[dup[0]].name);

    if(await confirm("Voulez vous afficher ce prospect?")){
        for (let i=0; i < dup.length; i++){
            console.log('Prospect ' + (i+1) + ' :\n', data[dup[i]]);
        }
    };
}

function splitRemark(remark) {                      // Découpe une remarque selon ';'
  return (remark || '').split(';');
}

function dateKey(entry) {                         // Transforme la date d'une entrée en nombre triable (20230412 pour le 12/04/23)
  const m = entry.match(DATE_REGEX);
  if (!m) return null;                                   // entrée sans date
  const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  return year * 10000 + Number(m[2]) * 100 + Number(m[1]);
}

function MergeRemarks(data, dup){               // Regroupe les remarques de plusieurs prospects en une seule, triée par date croissante
    prospects = [];
    for (let i of dup){
        prospects.push(data[i])
    }
    const seen = new Set();
    const entries = [];

    for (const prospect of prospects) {
        for (const raw of splitRemark(prospect.remark)) {
        const text = raw.replace(/\s+/g, ' ').trim();
        if (!text || seen.has(text)) continue;             // ignore les vides et les entrées identiques
        seen.add(text);
        entries.push({ text, key: dateKey(text) });
        }
    }

    entries.sort((a, b) => {
        if (a.key === null && b.key === null) return 0;
        if (a.key === null) return 1;                        // sans date : à la fin
        if (b.key === null) return -1;
        return a.key - b.key;                                // du plus ancien au plus récent
    });

    return entries.map((e) => e.text).join('; ');
}

async function DeleteDuplicates(data, dup, new_data){
    if(await confirm("Voulez-vous garder tous les prospects?")){
        return;
    }else if(await confirm("Voulez-vous concaténer les remarques?")){
        let remarque = MergeRemarks(data, dup);
        prosp_ex = data[dup[0]];
        prosp_ex.remark = remarque;
        console.log(prosp_ex);
        if(await confirm('Voulez vous ne garder que ce prospect?')){
            new_data.push(prosp_ex);
        }
    };
}

/*---------------------------Code Main------------------------------------*/

async function main(){

    // Préparation du tableau

    const data = process.argv[2]; // Récupère le fichier qu'on a mis en argument, "2" parce que c'est comme ça hein 0 pour node et 1 pour checkduplicates.js
    if (!data) {
    console.error('Usage : node checkduplicates.js <fichier>');
    process.exit(1);
    }

    const content = fs.readFileSync(data, 'utf-8'); 
    const parser = new VpfParser(false, false);
    parser.parse(content);
    const records = parser.parsedProspects                 // records est donc le tableau avec tous les prospects séparés
    
    /*-------------------------Début du code avec le tableau prêt------------------------------------------*/


    // Liste de tous les prospects qui sont en double dans le tableau
    let duplicates_id = checkAllduplicates(records);

    // On veut ranger la liste duplicates_id pour avoir des sous-listes de même prospects
    let duplicates = organize_duplicates(duplicates_id, records);
    

    // On fini le programme si il n'y a pas de doublon
    if (duplicates_id.length === 0){                    
        console.log("Pas de doublon dans ce fichier");
        return
    }

    // Pour chaque groupe de doublons
    let new_records = [];
    for (let i=0; i < duplicates.length; i++){                  
        await ShowDuplicates(records, duplicates[i], i+1);      // On propose l'affichage 
        await DeleteDuplicates(records, duplicates[i], new_records);         // On propose de choisir celui à garder
    }

    for (let i=0; i<records.length; i++){
        if (!duplicates_id.includes(i)){
            new_records.push(records[i]);
        }
    }
    console.log('New records = \n', new_records);

};

main();
