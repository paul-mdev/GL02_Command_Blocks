import path from 'node:path';
import { chargerBase, parserDateFr } from '../core/chargerBase.js';
import { genererVueSecteurs, genererChronologie } from '../core/visualisations.js';

function valeur(args, option) { const i=args.indexOf(option); return i>=0 ? args[i+1] : null; }
function valeurs(args, option) { const r=[]; for(let i=0;i<args.length;i++) if(args[i]===option&&args[i+1]) r.push(args[i+1]); return r; }
function dateOption(args, option) { const v=valeur(args,option); if(!v) return null; const d=parserDateFr(v); if(!d) throw Object.assign(new Error(`Date invalide pour ${option} : ${v} (format attendu JJ/MM/AAAA).`),{code:3}); return d; }
function aide() { console.log(`SyncProspect — fonctionnalités EF08 et EF09\n\nCommandes :\n  node src/index.js vue-secteurs BASE --sortie VUE.html|VUE.svg [--date-ref JJ/MM/AAAA] [--forcer]\n  node src/index.js chronologie BASE (--prospect "CRITÈRE" | --entreprise "NOM")... [--depuis JJ/MM/AAAA] [--jusqua JJ/MM/AAAA] --sortie CHRONO.html|CHRONO.svg [--forcer]\n\n--forcer permet de remplacer un fichier de sortie existant.`); }

export async function executer(args) {
  const commande=args[0];
  if (!commande || commande==='--help' || commande==='-h') { aide(); return 0; }
  const repertoire=args[1];
  const sortie=valeur(args,'--sortie');
  if (!repertoire || !sortie) throw Object.assign(new Error('Arguments manquants. Consultez --help.'),{code:3});
  const base=await chargerBase(path.resolve(repertoire));
  for (const anomalie of base.anomalies ?? []) {
    console.log(`${path.relative(path.resolve(repertoire), anomalie.fichier)}:${anomalie.ligne}: AVERTISSEMENT ${anomalie.code} - ${anomalie.message}`);
  }
  if (commande==='vue-secteurs') {
    const dateRef=dateOption(args,'--date-ref') ?? new Date();
    const resume=await genererVueSecteurs(base,{sortie:path.resolve(sortie),dateRef,forcer:args.includes('--forcer')});
    console.log(`Vue par secteur créée : ${sortie}`);
    console.log('\nDomaine | Nombre de prospects | Contact le plus récent');
    for(const r of resume) console.log(`${r.domaine} | ${r.nombre} | ${r.dernierContact}`);
    if (!base.prospects.length) console.log('A06 - Aucun prospect');
    return base.anomalies?.length ? 1 : 0;
  }
  if (commande==='chronologie') {
    const resultat=await genererChronologie(base,{sortie:path.resolve(sortie),prospects:valeurs(args,'--prospect'),entreprises:valeurs(args,'--entreprise'),depuis:dateOption(args,'--depuis'),jusqua:dateOption(args,'--jusqua'),forcer:args.includes('--forcer')});
    console.log(`Chronologie créée : ${sortie}`);
    for(const r of resultat.valeurs) console.log(`${new Date(r.date).toLocaleDateString('fr-FR')} | ${r.personne} | ${r.domaine} | ${r.remarque}`);
    for(const p of resultat.sansContact) console.log(`A08 - ${p}`);
    return base.anomalies?.length ? 1 : 0;
  }
  throw Object.assign(new Error(`Commande inconnue : ${commande}. Consultez --help.`),{code:3});
}
