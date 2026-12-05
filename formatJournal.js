import { readFile, writeFile } from 'node:fs/promises';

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

const totauxCommercial = async() => {
  let data = await readFile('BASE/journal_imports.txt', 'utf8', (err, data) => {});
  let totalDepot = 0;
  let totalAjoutes = 0;
  let totalFusionnes = 0;
  let totalRejetes = 0;
  let dateDernierDepot = '';
  data = data.split('\n');
  for (let i = 0; i < data.length; i++) {
    let ligne = data[i];
    if (ligne == '') { continue; }      // on ignore les lignes vides
    let champs = ligne.split(';');
    totalDepot += 1;
    totalAjoutes += parseInt(champs[4]);
    totalFusionnes += parseInt(champs[5]);
    totalRejetes += parseInt(champs[6]);
    if (dateDernierDepot < champs[0] || dateDernierDepot == '') {
      dateDernierDepot = champs[0];
    }
  }
  return { totalDepot, totalAjoutes, totalFusionnes, totalRejetes, dateDernierDepot };
} 

const parseurJournal = () => {
  var data = "2024-06-10T14:30:00;Durand;contacts_durand.vcf;91;48;31;12\n2024-06-10T14:30:00;Durand;contacts_durand.vcf;91;48;31;12\n2024-06-10T14:30:00;Durand;contacts_durand.vcf;91;48;31;12\n";
  var separator = /([\r\n;])/;
  data = data.split(separator);
  data = data.filter((val, idx) => !val.match(separator));      // on enlève les séparateurs 
  // en construction
  let erreurs = 0;
  return data, erreurs;
}

console.log(parseurJournal());

if (false) {      //commande de test
  console.log(ajoutLigne('2024', '06', '10', '14', 30, 0, 'Durand', 'contacts_durand.vcf', 48, 31, 12, 5));
  let n = 1; 
  console.log(leftFillNum(n, 2));
}

const gestionDesErreurs = (erreurs) => {}

console.log(await totauxCommercial());

//export { ajoutLigne };

