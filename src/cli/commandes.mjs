import path from 'node:path';
import { chargerBase, parserDateFr } from '../core/chargerBase.mjs';
import { genererVueSecteurs, genererChronologie } from '../core/visualisations.mjs';
import { analyserCoordination } from '../core/coordination.mjs';

function valeur(args, option) { const i=args.indexOf(option); return i>=0 ? args[i+1] : null; }
function valeurs(args, option) { const r=[]; for(let i=0;i<args.length;i++) if(args[i]===option&&args[i+1]) r.push(args[i+1]); return r; }
function dateOption(args, option) { const v=valeur(args,option); if(!v) return null; const d=parserDateFr(v); if(!d) throw Object.assign(new Error(`Date invalide pour ${option} : ${v} (format attendu JJ/MM/AAAA).`),{code:3}); return d; }
function aide() { console.log(`SyncProspect — EF07, EF08 et EF09\n\nCommandes :\n  node src/index.mjs coordination BASE [--fenetre JOURS]\n  node src/index.mjs vue-secteurs BASE --sortie VUE.html|VUE.svg [--date-ref JJ/MM/AAAA] [--forcer]\n  node src/index.mjs chronologie BASE (--prospect "CRITÈRE" | --entreprise "NOM")... [--depuis JJ/MM/AAAA] [--jusqua JJ/MM/AAAA] --sortie CHRONO.html|CHRONO.svg [--forcer]\n\n--fenetre vaut 30 jours par défaut. --forcer permet de remplacer un graphique existant.`); }

export async function executer(args) {
  const commande=args[0];
  if (!commande || commande==='--help' || commande==='-h') { aide(); return 0; }
  const repertoire=args[1];
  const sortie=valeur(args,'--sortie');
  if (!repertoire) throw Object.assign(new Error('Base manquante. Consultez --help.'),{code:3});
  if (commande !== 'coordination' && !sortie) throw Object.assign(new Error('Fichier de sortie manquant. Consultez --help.'),{code:3});
  const base=await chargerBase(path.resolve(repertoire));
  for (const anomalie of base.anomalies ?? []) {
    console.log(`${path.relative(path.resolve(repertoire), anomalie.fichier)}:${anomalie.ligne}: AVERTISSEMENT ${anomalie.code} - ${anomalie.message}`);
  }
  if (commande==='coordination') {
    const valeurFenetre=valeur(args,'--fenetre');
    const fenetre=valeurFenetre === null ? 30 : Number(valeurFenetre);
    if (!Number.isInteger(fenetre) || fenetre < 0) throw Object.assign(new Error('EF07 - --fenetre doit être un nombre entier positif ou nul.'),{code:3});
    const rapport=analyserCoordination(base,{fenetre});
    console.log(`Coordination commerciale (contacts rapprochés : moins de ${fenetre} jours)`);
    console.log('\n1. Personnes démarchées dans plusieurs domaines');
    if (!rapport.multiDomaines.length) console.log('Aucun cas détecté.');
    for(const g of rapport.multiDomaines) {
      console.log(`- ${g.libelle} : ${g.domaines.join(', ')}`);
      for(const p of g.prospects) {
        const dernier=p.historique.at(-1)?.date;
        const commerciaux=[...(Array.isArray(p.commerciaux)?p.commerciaux:[]),p.commercial].filter(Boolean);
        const commercial=commerciaux.length ? ` — commercial(s) : ${[...new Set(commerciaux)].join(', ')}` : '';
        console.log(`  ${p.domaine} : ${dernier ? new Date(dernier).toLocaleDateString('fr-FR',{timeZone:'UTC'}) : 'aucun contact daté'}${commercial}`);
      }
    }
    console.log('\n2. Entreprises démarchées via plusieurs interlocuteurs');
    if (!rapport.multiInterlocuteurs.length) console.log('Aucun cas détecté.');
    for(const g of rapport.multiInterlocuteurs) {
      console.log(`- ${g.libelle} : ${g.personnes.map(p=>p.nom).join(', ')}`);
      for(const p of g.personnes) if(p.commerciaux.length) console.log(`  ${p.nom} — commercial : ${p.commerciaux.join(', ')}`);
    }
    console.log(`\n3. Contacts rapprochés (moins de ${fenetre} jours)`);
    if (!rapport.contactsRapproches.length) console.log('Aucun cas détecté.');
    for(const c of rapport.contactsRapproches) {
      const commercial=c.commerciaux.length ? ` — commercial(s) : ${c.commerciaux.join(', ')}` : '';
      const dateA=new Date(c.dateA).toLocaleDateString('fr-FR',{timeZone:'UTC'});
      const dateB=new Date(c.dateB).toLocaleDateString('fr-FR',{timeZone:'UTC'});
      const intervalle=`${c.jours} ${c.jours===1?'jour':'jours'} d'intervalle`;
      console.log(`- ${c.personneA}, ${c.domaineA} (${dateA}) et ${c.personneB}, ${c.domaineB} (${dateB}) : ${intervalle}${commercial}`);
    }
    const aucunCas=!rapport.multiDomaines.length&&!rapport.multiInterlocuteurs.length;
    if(aucunCas) console.log('Aucune sollicitation multiple détectée.');
    return base.anomalies?.length ? 1 : 0;
  }
  if (commande==='vue-secteurs') {
    const dateRef=dateOption(args,'--date-ref') ?? new Date();
    const resume=await genererVueSecteurs(base,{sortie:path.resolve(sortie),dateRef,forcer:args.includes('--forcer')});
    console.log(`Vue par secteur créée : ${sortie}`);
    console.log('\nDomaine | Nombre de prospects | Contact le plus récent');
    for(const r of resume) console.log(`${r.domaine} | ${r.nombre} | ${r.dernierContact}`);
    if (!base.prospects.length) console.log('A06 - Aucun prospect');
    return base.anomalies?.length || !base.prospects.length ? 1 : 0;
  }
  if (commande==='chronologie') {
    const resultat=await genererChronologie(base,{sortie:path.resolve(sortie),prospects:valeurs(args,'--prospect'),entreprises:valeurs(args,'--entreprise'),depuis:dateOption(args,'--depuis'),jusqua:dateOption(args,'--jusqua'),forcer:args.includes('--forcer')});
    console.log(`Chronologie créée : ${sortie}`);
    for(const r of resultat.valeurs) console.log(`${new Date(r.date).toLocaleDateString('fr-FR')} | ${r.personne} | ${r.domaine} | ${r.remarque}`);
    for(const p of resultat.sansContact) console.log(`A08 - ${p}`);
    return base.anomalies?.length || resultat.sansContact.length ? 1 : 0;
  }
  throw Object.assign(new Error(`Commande inconnue : ${commande}. Consultez --help.`),{code:3});
}
