import { readFile, writeFile } from 'node:fs';

// printf "%0*d" width num
function leftFillNum(num, targetLength) {
  return num.toString().padStart(targetLength, "0");      // tu as toujours target length moins le nombre de chiffres de num de 0 avant ton num
}

const ajoutLigne = (annee, mois, jours, heure, minute, seconde, nomCommercial, fichier, 
  nbAjoutes, nbFusionnes, nbRejetes) => {
  let nBCandidats = nbAjoutes + nbFusionnes+ nbRejetes;
  // suit le format défini dans le cahier des charges. Exemple: 2024-06-10T14:30:00;Durand;contacts_durand.vcf;91;48;31;12 
  let nouvelleLigne = leftFillNum(annee, 4) + '-' + leftFillNum(mois, 2) 
   + '-' + leftFillNum(jours, 2) + 'T' + leftFillNum(heure, 2) + ':' + leftFillNum(minute, 2) + ':' + leftFillNum(seconde, 2)
   + ';' + nomCommercial + ';' + fichier + ';' + nBCandidats + ';' + nbAjoutes 
   + ';' + nbFusionnes + ';' + nbRejetes + '\n';
  writeFile('BASE/journal_imports.txt', nouvelleLigne, { flag: 'a' }, err => {});
  return nouvelleLigne;
}

const totauxCommercial = () => {
// fonction non implementée pour l'instant
}

const parseurJournal = () => {
  var data = "2024-06-10T14:30:00;Durand;contacts_durand.vcf;91;48;31;12\n2024-06-10T14:30:00;Durand;contacts_durand.vcf;91;48;31;12\n2024-06-10T14:30:00;Durand;contacts_durand.vcf;91;48;31;12\n";
  var separator = /([\r\n;])/;
  data = data.split(separator);
  data = data.filter((val, idx) => !val.match(separator));      // on enlève les séparateurs 
  // en construction
  
  return data, erreurs;
}

console.log(parseurJournal());

if (false) {      //commande de test
  console.log(ajoutLigne('2024', '06', '10', '14', 30, 0, 'Durand', 'contacts_durand.vcf', 48, 31, 12, 5));
  let n = 1; 
  console.log(leftFillNum(n, 2));
}


export { ajoutLigne };