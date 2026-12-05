const fs = require('fs'); // Import des fonctions de node avec fs
const BpParser = require('./src/parser/BpParser.js');        // On récupère le BpParser

function isduplicate(a, b){             // Prend deux prospects et compare les prénoms et noms ou alors l'entreprise -> 0: pas duplicate, 1: Meme personne, 2: Meme entreprise
        if(a.name === b.name
      && a.firstName === b.firstName){
        return 1;
      }else if(a.company === b.company){
        return 2;
      }else{                                        //renvoie true si c'est un doublon
        return 0;
      }
}

function checkduplicates(table){                  // Vérifie en croisant tous les prospects si il y a des doublons complets
    let dup = [];
    for (let i = 0; i < table.length; i++) {                  
        for (let j = i + 1; j < table.length; j++) {
            if (isduplicate(table[i], table[j])!==0) {
                if (!dup.includes(i)){dup.push(i)}
                if (!dup.includes(j)){dup.push(j)}
            }
        }
    }
    return dup;
}

function organize_person_duplicates(dup_id, table){         // On veut ranger la liste duplicates_id pour avoir des sous-listes de même prospects
        let index = 0;
        let duplicates = [];
        for (let i=0; i < dup_id.length; i++){
            if(!duplicates.flat(Infinity).includes(dup_id[i])){
                duplicates.push([]);
                for (let j=i+1; j < dup_id.length; j++){
                    if(isduplicate(table[dup_id[i]], table[dup_id[j]])===1){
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
        while(duplicates[duplicates.length-1].length === 0){
            duplicates.pop();
        }

        return duplicates;
}

function organize_company_duplicates(dup_id,table){        // On veut ranger la liste duplicates_id pour avoir des sous-listes de même prospects
        let index = 0;
        let duplicates = [];
        for (let i=0; i < dup_id.length; i++){
            if(!duplicates.flat(Infinity).includes(dup_id[i])){
                duplicates.push([]);
                for (let j=i+1; j < dup_id.length; j++){
                    if(isduplicate(table[dup_id[i]], table[dup_id[j]])===2){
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
        while(duplicates[duplicates.length-1].length === 0){
            duplicates.pop();
        }
        return duplicates;
}

/*---------------------------Code Export------------------------------------*/

async function PreparateTable(file) {
  const parser = new BpParser();                      
  const result = await parser.load([file]);            // un TABLEAU de chemins, pas du contenu
  if (result.exitCode === 3) {                         // chemin invalide ou illisible
    throw new Error(result.anomalies[0].message);
  }
  return result.prospects;                             // le tableau d'objets Prospect
}

function Duplicates(table){

    // Liste de tous les prospects qui sont en double dans le tableau
    let duplicates_id = checkduplicates(table);


    return {
        SamePerson: organize_person_duplicates(duplicates_id, table),     // On veut ranger la liste duplicates_id pour avoir des sous-listes de même prospects
        SameCompany: organize_company_duplicates(duplicates_id, table)
    }


}

function DeleteDuplicates(data, dup, new_data){

}

function describeProspect(p) {
    return p.firstName + ' ' + p.name + ' | ' + p.company + ' | ' + p.role + ' | ' + p.email
        + ' | ' + p.phone1 + (p.phone2 ? ' / ' + p.phone2 : '')
        + '\n      Remarque : ' + (p.remark || '(aucune)');
}

module.exports = {Duplicates, PreparateTable, describeProspect};
