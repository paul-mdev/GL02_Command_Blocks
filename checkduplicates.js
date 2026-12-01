const fs = require('fs'); // Import des fonctions de node avec fs
const VpfParser = require('./src/parser/VpfParser.js'); // On récupère le VpfParser

async function main(){

    const data = process.argv[2]; // Récupère le fichier qu'on a mis en argument, "2" parce que c'est comme ça hein 0 pour node et 1 pour checkduplicates.js
    if (!data) {
    console.error('Usage : node checkduplicates.js <fichier>');
    process.exit(1);
    }

    const content = fs.readFileSync(data, 'utf-8'); 
    const parser = new VpfParser(false, false);
    parser.parse(content);
    const records = parser.parsedProspects                 // records est donc le tableau avec tous les prospects séparés

    console.log(records);
    
    // Début du code avec le tableau prêt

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

    function ToDoIfDuplicates(prospect1_ind, prospect2_ind) {
        console.log('Doublon : positions ' + prospect1_ind + ' et ' + prospect2_ind + ' (' + records[prospect1_ind].name + ')');
    }


    for (let i = 0; i < records.length; i++) {                  // Vérifie en croisant tous les prospects si il y a des doublons
        for (let j = i + 1; j < records.length; j++) {
            if (isduplicate(records[i], records[j])) {
                ToDoIfDuplicates(i, j);
            }
        }
    }
    
    
};

main();
