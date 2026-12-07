import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';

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

const totauxCommercial = async () => {
    const { listeEntrees, erreurs } = await parseurJournal();
    const parCommercial = new Map();

    for (const entree of listeEntrees) {
        const { nomCommercial, temps } = entree;

        if (!parCommercial.has(nomCommercial)) {
            parCommercial.set(nomCommercial, {
                commercial: nomCommercial,
                totalDepot: 0,
                totalCandidats: 0,
                totalAjoutes: 0,
                totalFusionnes: 0,
                totalRejetes: 0,
                dateDernierDepot: temps
            });
        }

        const totaux = parCommercial.get(nomCommercial);
        totaux.totalDepot += 1;
        totaux.totalCandidats += entree.nbCandidats;
        totaux.totalAjoutes += entree.nbAjoutes;
        totaux.totalFusionnes += entree.nbFusionnes;
        totaux.totalRejetes += entree.nbRejetes;
    }

    return { reponse: [...parCommercial.values()], erreurs };
};

const parseurJournal = async () => {
  let listeEntrees = [];
  let erreurs = [];
  if (!existsSync('BASE/journal_imports.txt')) {
    erreurs.push("E01");
    return { listeEntrees, erreurs };
  }

  let data = await readFile('BASE/journal_imports.txt', 'utf8');
  var separator = /\r?\n/;
  const lignes = data.split(separator);
  let nbLigne = 0;
  for (const ligne of lignes) {
    nbLigne++;
    if (ligne.trim() === "") continue;
    const champs = ligne.split(';');
    if (champs.length !== 7) {
      erreurs.push("A07: Ligne " + nbLigne );
      continue;
    }
    let temps = champs[0];
    const regex = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/;
    if (!regex.test(temps)) {
      erreurs.push("A07: Ligne " + nbLigne );
      continue;
    }
    let nomCommercial = champs[1];
    let fichier = champs[2]
    let nbCandidats = parseInt(champs[3]);
    let nbAjoutes = parseInt(champs[4]);
    let nbFusionnes = parseInt(champs[5]);
    let nbRejetes = parseInt(champs[6]);
    if (nomCommercial === "" || fichier === "" || isNaN(nbCandidats) || isNaN(nbAjoutes) || isNaN(nbFusionnes) || isNaN(nbRejetes)) {
      erreurs.push("A07: Ligne " + nbLigne );
      continue;
    }
    else if (nbCandidats !== nbAjoutes + nbFusionnes + nbRejetes) {
      erreurs.push("A07: Ligne " + nbLigne );
      continue;
    }
    // on doit faire la vérification qu'on a 7 valeurs si elles sont incorrectes. On s'adresse avec un index. Premiere valeur avec l'index 0 sera le temps. On regarde si le temps est valide.
    listeEntrees.push({ temps, nomCommercial, fichier, nbCandidats, nbAjoutes, nbFusionnes, nbRejetes }); 
  }
  listeEntrees.sort((a, b) => new Date(b.temps) - new Date(a.temps));     
  return  { listeEntrees, erreurs };
}
   
  /* let test = await parseurJournal();
  console.log(JSON.stringify(test, null, 2)); 
  console.log(ajoutLigne('2024', '06', '10', '14', 30, 0, 'Durand', 'contacts_durand.vcf', 48, 31, 12, 5));
  let n = 1; 
  console.log(leftFillNum(n, 2)); 
  console.log(JSON.stringify(await totauxCommercial(), null, 2));*/


export { ajoutLigne, totauxCommercial, parseurJournal };

