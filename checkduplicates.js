const fs = require('fs'); // Import des fonctions de node avec fs
const VpfParser = require('./src/parser/VpfParser.js'); // On récupère le VpfParser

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

function checkFullduplicates(table){                  // Vérifie en croisant tous les prospects si il y a des doublons complets
    let dup = [];
    for (let i = 0; i < table.length; i++) {                  
        for (let j = i + 1; j < table.length; j++) {
            if (isduplicate(table[i], table[j])) {
                if (!dup.includes(i)){dup.push(i)}
                if (!dup.includes(j)){dup.push(j)}
            }
        }
    }
    return dup;
}

function checkSemiduplicates(table){                  // Vérifie en croisant tous les prospects si il y a des doublons partiels (même entreprise)
    let dup = [];
    for (let i = 0; i < table.length; i++) {
        for (let j = i + 1; j < table.length; j++) {
            if (table[i].company === table[j].company) {
                if (!dup.includes(i)){dup.push(i)}
                if (!dup.includes(j)){dup.push(j)}
            }
        }
    }
    return dup;
}

function organize_fullduplicates(dup_id, table){         // On veut ranger la liste duplicates_id pour avoir des sous-listes de même prospects
        let index = 0;
        let duplicates = [];
        for (let i=0; i < dup_id.length; i++){
            if(!duplicates.flat(Infinity).includes(dup_id[i])){
                duplicates.push([]);
                for (let j=i+1; j < dup_id.length; j++){
                    if(isduplicate(table[dup_id[i]], table[dup_id[j]])){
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

function organize_semiduplicates(dup_id, table){         // On veut ranger la liste duplicates_id pour avoir des sous-listes de même prospects
        let index = 0;
        let duplicates = [];
        for (let i=0; i < dup_id.length; i++){
            if(!duplicates.flat(Infinity).includes(dup_id[i])){
                duplicates.push([]);
                for (let j=i+1; j < dup_id.length; j++){
                    if(table[dup_id[i]].company === table[dup_id[j]].company){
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

/*---------------------------Code Export------------------------------------*/

function PreparateTable(data){                      // Renvoie le tableau avec tous les prospects séparés
    const parser = new VpfParser(false, false);
    parser.parse(data);
    return parser.parsedProspects;             
}

function FullDuplicates(data){

    // Préparation du tableau
    const records = PreparateTable(data);

    // Liste de tous les prospects qui sont en double dans le tableau
    let duplicates_id = checkFullduplicates(records);

    // On veut ranger la liste duplicates_id pour avoir des sous-listes de même prospects
    let duplicates = organize_fullduplicates(duplicates_id, records);

    return duplicates;
}

function SemiDuplicates(data){

    // Préparation du tableau
    const records = PreparateTable(data);

    // Liste de tous les prospects qui sont en double dans le tableau
    let duplicates_id = checkSemiduplicates(records);

    // On veut ranger la liste duplicates_id pour avoir des sous-listes de même prospects
    let duplicates = organize_semiduplicates(duplicates_id, records);

    return duplicates;
}

function ShowProspect(data, id){
    const records = PreparateTable(data);
    return records[id];
}

function DeleteDuplicates(data, dup, new_data){

}

module.exports = {FullDuplicates, ShowProspect, PreparateTable, SemiDuplicates};
