const fs = require('fs'); // Import des fonctions de node avec fs
const BpParser = require('./src/parser/BpParser.js');        // On récupère le BpParser
const readline = require('node:readline/promises');
const BpExporter = require('./src/exporter/BpExporter.js');   // le même fichier que dans caporalCli.js (là-bas : ./exporter/BpExporter.js)

const DATE_REGEX = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})/; 

function splitRemark(remark) {                      // Découpe une remarque selon ';'
    return (remark || '').split(';');
}

function dateKey(entry) {                           // Transforme la date d'une entrée en nombre triable (20230412 pour le 12/04/23)
  const m = entry.match(DATE_REGEX);
  if (!m) return null;                              // entrée sans date
  const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  return year * 10000 + Number(m[2]) * 100 + Number(m[1]);
}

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

function checkduplicates(table){                  // Vérifie en croisant tous les prospects si il y a des doublons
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

function check_a_jour(table, dup_person, dup_company){         // Donne quels prospects sont les plus à jour pour chaque groupe de doublons
    let person_a_jour = [];
    let company_a_jour = [];
    for(let i=0; i<dup_person.length; i++){
        let max_date = 0;
        let a_jour = -1;
        for(let j=0; j<dup_person[i].length; j++){
            let remarks = splitRemark(table[dup_person[i][j]].remark);
            for(let remark of remarks){
                let date = dateKey(remark);
                if(date > max_date){
                    max_date = date;
                    a_jour = dup_person[i][j];
                }
            }
        }
        person_a_jour.push(a_jour);
    }
    for(let i=0; i<dup_company.length; i++){
        let max_date = 0;
        let a_jour = -1;
        for(let j=0; j<dup_company[i].length; j++){
            let remarks = splitRemark(table[dup_company[i][j]].remark);
            for(let remark of remarks){
                let date = dateKey(remark);
                if(date > max_date){
                    max_date = date;
                    a_jour = dup_company[i][j];
                }
            }
        }
        company_a_jour.push(a_jour);
    }
    return {person: person_a_jour, company: company_a_jour};
}

async function ask(question) {                       // Pose une question dans le terminal et renvoie la réponse
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const answer = await rl.question(question);
    rl.close();
    return answer.trim();
}

function MergeRemarks(table, group) {                // Toutes les remarques du groupe en une seule, de la plus ancienne à la plus récente
    let entries = [];
    for (let index of group) {
        for (let entry of splitRemark(table[index].remark)) {
            entry = entry.trim();
            if (entry !== '' && !entries.includes(entry)) {      // on ignore les entrées vides et celles déjà présentes
                entries.push(entry);
            }
        }
    }
    entries.sort((a, b) => (dateKey(a) || 0) - (dateKey(b) || 0));
    return entries.join('; ');
}

async function AskWhichToKeep(group, best, table, logger) {      // Montre les fiches du groupe et demande laquelle garder
    group.forEach((index, k) => {
        logger.info((k + 1) + ". " + (index === best ? "[à jour] " : "") + describeProspect(table[index]));
    });
    while (true) {
        const answer = await ask("Quelle fiche garder ? (Entrée = " + (group.indexOf(best) + 1) + ") ");
        if (answer === "") return best;                          // Entrée = la fiche à jour proposée
        const n = Number(answer);
        if (Number.isInteger(n) && n >= 1 && n <= group.length) return group[n - 1];
        logger.info("Réponse invalide.");
    }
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
    let sameperson = organize_person_duplicates(duplicates_id, table);          // On veut ranger la liste duplicates_id pour avoir des sous-listes de même prospects
    let samecompany = organize_company_duplicates(duplicates_id, table);
    let dup_a_jour = check_a_jour(table, sameperson, samecompany);
    return {
        SamePerson: sameperson,     
        SameCompany: samecompany,
        AJour: dup_a_jour
    }
}

async function DeleteDuplicatesPerson(table, duplicates, options, logger, file) {
    let to_remove = [];                                          // positions des fiches à supprimer
    let to_keep = [];                                            // positions des fiches conservées

    // 1) Pour chaque groupe de même personne : quelle fiche garder ?
    for (let i = 0; i < duplicates.SamePerson.length; i++) {
        const group = duplicates.SamePerson[i];
        let keep = duplicates.AJour.person[i];                   // proposition par défaut : la fiche à jour

        if (options.auto && new Set(group.map((index) => table[index].company)).size > 1) {
            logger.info("Groupe " + (i + 1) + " ignoré : entreprises différentes (homonymes possibles).");
            continue;                                            // en auto, personne pour trancher : on ne touche à rien
        }
        if (!options.auto) {                                     // INTERRUPTEUR 1 : sans --auto, on demande
            keep = await AskWhichToKeep(group, keep, table, logger);
        }

        table[keep].remark = MergeRemarks(table, group);         // l'historique des remarques est gardé dans la fiche conservée
        to_keep.push(keep);
        group.forEach((index) => { if (index !== keep) to_remove.push(index); });
    }

    if (to_remove.length === 0) {
        logger.info("Rien à supprimer.");
        return;
    }

    // 2) INTERRUPTEUR 2 : avec --simulation, on montre ce qui changerait et on n'écrit RIEN
    if (options.simulation) {
        logger.info("SIMULATION : " + to_remove.length + " fiche(s) seraient supprimées :");
        to_remove.forEach((index) => logger.info("    [" + index + "] " + describeProspect(table[index])));
        logger.info("Fiches conservées (remarques fusionnées) :");
        to_keep.forEach((index) => logger.info("    [" + index + "] " + describeProspect(table[index])));
        return;
    }

    // 3) Sinon : sauvegarde d'abord, écriture ensuite
    fs.copyFileSync(file, file + "." + Date.now() + ".bak");     // sauvegarde AVANT de modifier quoi que ce soit
    const kept_prospects = table.filter((prospect, index) => !to_remove.includes(index));
    await new BpExporter().export(kept_prospects, file, { domains: [], force: true });
    logger.info(to_remove.length + " fiche(s) supprimée(s). Sauvegarde créée à côté de " + file);
}

async function DeleteDuplicatesCompany(table, duplicates, options, logger, file){
    let to_remove = [];                                          // positions des fiches à supprimer
    let to_keep = [];                                            // positions des fiches conservées

    // 1) Pour chaque groupe de même entreprise : quelle fiche garder ?
    for (let i = 0; i < duplicates.SameCompany.length; i++) {
        const group = duplicates.SameCompany[i];
        let keep = duplicates.AJour.company[i];                  // proposition par défaut : la fiche à jour

        if (options.auto && new Set(group.map((index) => table[index].company)).size > 1) {
            logger.info("Groupe " + (i + 1) + " ignoré : entreprises différentes (homonymes possibles).");
            continue;                                            // en auto, personne pour trancher : on ne touche à rien
        }
        if (!options.auto) {                                     // INTERRUPTEUR 1 : sans --auto, on demande
            keep = await AskWhichToKeep(group, keep, table, logger);
        }

        table[keep].remark = MergeRemarks(table, group);         // l'historique des remarques est gardé dans la fiche conservée
        to_keep.push(keep);
        group.forEach((index) => { if (index !== keep) to_remove.push(index); });
    }

    if (to_remove.length === 0) {
        logger.info("Rien à supprimer.");
        return;
    }

    // 2) INTERRUPTEUR 2 : avec --simulation, on montre ce qui changerait et on n'écrit RIEN
    if (options.simulation) {
        logger.info("SIMULATION : " + to_remove.length + " fiche(s) seraient supprimées :");
        to_remove.forEach((index) => logger.info("    [" + index + "] " + describeProspect(table[index])));
        logger.info("Fiches conservées (remarques fusionnées) :");
        to_keep.forEach((index) => logger.info("    [" + index + "] " + describeProspect(table[index])));
        return;
    }

    // 3) Sinon : sauvegarde d'abord, écriture ensuite
    fs.copyFileSync(file, file + "." + Date.now() + ".bak");     // sauvegarde AVANT de modifier quoi que ce soit
    const kept_prospects = table.filter((prospect, index) => !to_remove.includes(index));
    await new BpExporter().export(kept_prospects, file, { domains: [], force: true });
    logger.info(to_remove.length + " fiche(s) supprimée(s). Sauvegarde créée à côté de " + file);
}

function describeProspect(p) {
    return p.firstName + ' ' + p.name + ' | ' + p.company + ' | ' + p.role + ' | ' + p.email
        + ' | ' + p.phone1 + (p.phone2 ? ' / ' + p.phone2 : '')
        + '\n      Remarque : ' + (p.remark || '(aucune)');
}

function ShowAJour(a_jour, table, logger, i, key, options) {
    if (key === "SamePerson") {
        logger.info("Prospect le plus à jour: " + a_jour.person[i]);
        if (options.show) {
            a_jour.person.forEach((index) => logger.info("    [" + index + "] " + describeProspect(table[index])));
        }
    }
    if (key === "SameCompany") {
        logger.info("Prospect le plus à jour: " + a_jour.company[i]);
        if (options.show) {
            a_jour.company.forEach((index) => logger.info("    [" + index + "] " + describeProspect(table[index])));
        }
    }
}

function ShowAllProspects(categories, a_jour, records, options, logger) {
    for (const [key, groups] of categories) {
        if (groups.length === 0) continue;            // rien dans cette catégorie : on passe

        logger.info('---------' + key + ":"+ '---------');
        groups.forEach((group, i) => {
            logger.info("  Groupe de doublons " + (i + 1) + ": " + group.join(", "));

            if (options.show) {                       // option --show
                group.forEach((index) => logger.info("    [" + index + "] " + describeProspect(records[index])));
            }

            ShowAJour(a_jour, records, logger, i, key, options);
            logger.info(""); 
        });
        
    }
}

module.exports = {Duplicates, PreparateTable, describeProspect, ShowAllProspects, DeleteDuplicatesPerson, DeleteDuplicatesCompany};
