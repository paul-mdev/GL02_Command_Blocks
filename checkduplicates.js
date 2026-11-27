import { readFile, writeFile } from 'node:fs/promises'; // Import des fonctions readFile et writeFile de node 
//import { parse } from './parser.js'; // Import de la fonction parse? (à changer selon le parser) de parse.js

//const data = process.argv[2]; // Récupère le fichier qu'on a mis en argument, "2" parce que c'est comme ça hein 0 pour node et 1 pour checkduplicates.js
/*if (!data) {
  console.error('Usage : node checkduplicates.js <fichier>');
  process.exit(1);
}

const content = await readFile(data, 'utf-8'); 
const records = parse(content);                      // records est donc le tableau avec tous les éléments séparés
console.log(records.length);
*/


// Début du code avec le tableau prêt

const records = ['Domaine', 'Boissons', 'et', 'fontaine', 'à', 'eau,', 'Nom', 'Alberti,', 'Prénom', 'Alexandre,', 'Entreprise', 'ClearWater,', 'Fonction', 'Commercial,', 'Email', 'albertia@clearwater.fr,', 'Téléphone1', '0998099877,', 'Remarque', '12/10/25', 'Relancer,', 'souhaite', 'intégrer', "l'annuaire.", 'Nom', 'Smith,', 'Prénom', 'Dan,', 'Entreprise', 'Sodexim,', 'Fonction', 'Conseiller', 'clientèle,', 'Email', 'smithd@centre.fr,', 'Téléphone1', '0612001133,', 'Remarque', '12/04/23', '-', 'OK,', 'transfert', 'service', 'contrat;', '20/05/23', '-', 'Contrat.', 'Nom', 'Snok,', 'Prénom', 'Jim,', 'Entreprise', 'Sodexim,', 'Fonction', 'Conseiller', 'clientèle,', 'Email', 'jsnok@centre.fr,', 'Téléphone1', '06127269911,', 'Remarque', '', 'Nom','Smith,', 'Prénom', 'Dan,', 'Entreprise', 'Sodexim,', 'Fonction', 'Conseiller', 'clientèle,', 'Email', 'smithd@centre.fr,', 'Téléphone1', '0612001133,', 'Remarque', '18/11/22', '-', 'en', 'discussion'];
main();

function main(){
// On veut récupérer les index de tous les 'Nom'
let noms_indexes = [];
let last_index;
do{
    if (last_index === null){
        let cur_index = records.indexOf('Nom');
        noms_indexes.push(cur_index);
        last_index = cur_index;
    }
    else{
       let cur_index = records.indexOf('Nom', last_index+1); 
       noms_indexes.push(cur_index);
       last_index = cur_index;
    };
  }while(records.lastIndexOf('Nom') !== noms_indexes[noms_indexes.length - 1]);

// On vérifie si il y a un doublon de nom

let noms = [];
noms_indexes.forEach((index) => noms.push(records[index+1]));
console.log("Noms = " + noms)

let doublons_noms = noms.filter((item, index) => noms.indexOf(item) !== index);
  
if (doublons_noms.length === 0){             // Si il n'y a pas de doublon de nom, il n'y a pas de doublon de prospects
    console.log("Aucun doublon dans ce fichier")
    return;
}

// On est maintenant dans le cas où il y a des doublons_noms de Nom. Alors, on vérifie si il y a des doublons_noms de prospects
let doublons_prospects = [];

const isduplicate = (element) => {
    let i = 0
    const index_name1 = records.indexOf(element)
    const index_name2 = records.lastIndexOf(element)
    while(records[index_name2 + i] !== 'Remarque'){                             // On vérifie élément par élément si ils sont égaux entre le prospect1 et 2 qui ont le même nom
        if(records[index_name1+i] !== records[index_name2+i]){                  // On vérifie ça jusqu'à "Remarque"
            return;
        }
        i++;
    };
    doublons_prospects.push(element);                                           // Si on est sorti de la boucle c'est que tout est égal donc on push le nom
};

doublons_noms.forEach((element) => isduplicate(element));


console.log("Doublons prospects = " +doublons_prospects);

};
