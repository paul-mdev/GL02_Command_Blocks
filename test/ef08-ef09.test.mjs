import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chargerBase, dedoublonner, normaliser, parserDateFr } from '../src/core/chargerBase.mjs';
import { genererChronologie, genererVueSecteurs } from '../src/core/visualisations.mjs';

const ici=path.dirname(fileURLToPath(import.meta.url));
const data=path.resolve(ici,'../data_SujetB');
const tmp=path.join(os.tmpdir(),`syncprospect-ef08-ef09-${process.pid}`);

test.before(async()=>fs.mkdir(tmp,{recursive:true}));
test.after(async()=>fs.rm(tmp,{recursive:true,force:true}));

 test('charge les six domaines et les onze fiches du jeu de référence',async()=>{
  const b=await chargerBase(data); assert.equal(b.domaines.length,6); assert.equal(b.prospects.length,11);
 });
test('le chargement signale le téléphone invalide et les fiches dupliquées',async()=>{
  const b=await chargerBase(data);
  assert.equal(b.anomalies.filter(a=>a.code==='A02').length,1);
  assert.equal(b.anomalies.filter(a=>a.code==='A04').length,4);
  assert.match(b.anomalies.find(a=>a.code==='A02').message,/invalide; il est effacé/);
  assert.ok(b.prospects.find(p=>p.nom==='Snok').tel1==='');
});
 test('normalise les accents et les espaces',()=>assert.equal(normaliser('  Frédéric   DUCHÉMIN '),'frederic duchemin'));
 test('interprète les années sur deux chiffres comme 20AA',()=>assert.equal(parserDateFr('12/09/24').toISOString(),'2024-09-12T00:00:00.000Z'));
 test('dédoublonne les fiches dans leur domaine et conserve les domaines vides',async()=>{
  const b=await chargerBase(data); assert.equal(dedoublonner(b.prospects).length,8); assert.equal(b.domaines.length,6);
 });
 test('EF08 génère un SVG',async()=>{
  const b=await chargerBase(data); const out=path.join(tmp,'ef08.svg'); await import('node:fs/promises').then(fs=>fs.mkdir(tmp,{recursive:true}));
  await genererVueSecteurs(b,{sortie:out,dateRef:parserDateFr('03/11/2026'),forcer:true});
  const fs=await import('node:fs/promises'); assert.match(await fs.readFile(out,'utf8'),/<svg/);
 });
 test('EF09 regroupe Frederic Duchemin et récupère ses deux contacts',async()=>{
  const b=await chargerBase(data); const out=path.join(tmp,'ef09.svg');
  const r=await genererChronologie(b,{sortie:out,prospects:['Duchemin Frederic'],forcer:true});
  assert.equal(r.valeurs.length,2); assert.equal(new Set(r.valeurs.map(x=>x.personne)).size,1);
 });
 test('EF09 refuse les critères absents',async()=>{
  const b=await chargerBase(data); await assert.rejects(()=>genererChronologie(b,{sortie:path.join(tmp,'x.svg')}),/Aucun critère/);
 });

test('EF08 compte les prospects dédoublonnés par domaine et conserve les domaines vides',async()=>{
  const b=await chargerBase(data); const r=await genererVueSecteurs(b,{sortie:path.join(tmp,'ef08-resume.svg'),dateRef:parserDateFr('03/11/2026'),forcer:true});
  assert.deepEqual(Object.fromEntries(r.map(x=>[x.domaine,x.nombre])),{
    'Boissons et fontaine à eau':3,'Cession et transmission entreprise':0,'Comptabilité et gestion':0,
    'Imprimante Multifonction & Photocopieur':2,'Permanence Téléphonique':1,'Portiques de sécurité':2
  });
});

test('EF08 SVG exposes the required age legend, reference date, and prospect tooltips',async()=>{
  const b=await chargerBase(data);const out=path.join(tmp,'ef08-detail.svg');
  await genererVueSecteurs(b,{sortie:out,dateRef:parserDateFr('03/11/2026'),forcer:true});
  const svg=await fs.readFile(out,'utf8');
  for(const s of ['<svg','03/11/2026','Ancienneté du dernier contact','aucun contact daté','Prospects: Smith Dan','Prospects: Snok Jim','Prospects: Parc Marie','<title>Nombre de prospects:']) assert.ok(svg.includes(s),s);
  assert.ok(!/<text[^>]*>0\.4<\/text>/.test(svg),'L’axe des nombres doit utiliser des entiers');
});

test('EF08 classe correctement les contacts aux seuils de 6, 12 et 24 mois',async()=>{
  const reference=parserDateFr('03/11/2026');
  const dates=['03/11/2026','03/05/2026','03/11/2025','03/11/2024',null];
  const prospects=dates.map((date,i)=>({nom:`N${i}`,prenom:'Test',entreprise:'Société',email:`n${i}@exemple.fr`,domaine:'Domaine',historique:date?[{date:parserDateFr(date),texte:'Contact'}]:[]}));
  const out=path.join(tmp,'ef08-seuils.svg');
  await genererVueSecteurs({domaines:['Domaine'],prospects},{sortie:out,dateRef:reference,forcer:true});
  const svg=await fs.readFile(out,'utf8');
  for(const s of ['&lt; 6 mois','6 à 12 mois','1 à 2 ans','&gt; 2 ans','aucun contact daté','Prospects: N0 Test','Prospects: N1 Test','Prospects: N2 Test','Prospects: N3 Test','Prospects: N4 Test']) assert.ok(svg.includes(s),s);
});

test('EF08 HTML garde les tooltips, les noms et la légende',async()=>{
  const b=await chargerBase(data);const out=path.join(tmp,'ef08-detail.html');
  await genererVueSecteurs(b,{sortie:out,dateRef:parserDateFr('03/11/2026'),forcer:true});
  const html=await fs.readFile(out,'utf8');
  assert.match(html,/<!doctype html>/i);assert.match(html,/<svg/);assert.match(html,/<title>Nombre de prospects:/);assert.ok(html.includes('Prospects: Smith Dan'));
  assert.ok(html.includes('Ancienneté du dernier contact'));
});

test('EF09 regroupe une personne entre domaines et conserve chaque domaine dans les points',async()=>{
  const b=await chargerBase(data);const out=path.join(tmp,'ef09-domaines.svg');
  const r=await genererChronologie(b,{sortie:out,prospects:['fduchemin@staps.eu'],forcer:true});
  assert.equal(r.valeurs.length,2);assert.deepEqual(new Set(r.valeurs.map(x=>x.domaine)),new Set(['Portiques de sécurité','Imprimante Multifonction & Photocopieur']));
  const svg=await fs.readFile(out,'utf8');assert.ok(svg.includes('shape'));assert.ok(svg.includes('Prise de contact septembre 2024, non intéressé et bien énervé'));
  assert.ok(svg.includes('Duchemin Frederic (Staps)'));assert.ok(svg.includes('Imprimante Multifonction &amp; Photocopieur'));
  assert.ok((svg.match(/<title>Date du contact:/g)||[]).length===2);
});

test('EF09 dédoublonne seulement les remarques identiques par date, domaine et texte',async()=>{
  const d=parserDateFr('01/01/2024');
  const p=(domaine,texte)=>({nom:'Test',prenom:'Personne',entreprise:'Société',email:'test@example.com',domaine,historique:[{date:d,texte}]});
  const b={domaines:['A','B'],prospects:[p('A','Même'),p('A','Même'),p('A','Autre'),p('B','Même')]};
  const r=await genererChronologie(b,{sortie:path.join(tmp,'ef09-dedup.svg'),prospects:['test@example.com'],forcer:true});
  assert.equal(r.valeurs.length,3);assert.equal(r.valeurs.filter(x=>x.remarque==='Même').length,2);
});

test('EF09 inclut les dates aux deux bornes',async()=>{
  const b=await chargerBase(data);const r=await genererChronologie(b,{sortie:path.join(tmp,'ef09-bornes.svg'),prospects:['Duchemin Frederic'],depuis:parserDateFr('12/09/2024'),jusqua:parserDateFr('14/09/2024'),forcer:true});
  assert.deepEqual(r.valeurs.map(x=>x.date.slice(0,10)),['2024-09-12','2024-09-14']);
});

test('EF09 un prospect sans contact daté est affiché sans faire échouer le graphique',async()=>{
  const b=await chargerBase(data);const out=path.join(tmp,'ef09-sans-contact.svg');
  const r=await genererChronologie(b,{sortie:out,prospects:['Snok Jim'],forcer:true});
  assert.equal(r.valeurs.length,0);assert.match(r.sansContact[0],/aucun contact daté/);assert.match(await fs.readFile(out,'utf8'),/<svg/);assert.match(await fs.readFile(out,'utf8'),/aucun contact daté/);
});

test('EF09 ne signale pas A08 si le filtre masque un historique daté',async()=>{
  const b=await chargerBase(data);const r=await genererChronologie(b,{sortie:path.join(tmp,'ef09-filtre-vide.svg'),prospects:['Duchemin Frederic'],depuis:parserDateFr('01/01/2025'),forcer:true});
  assert.equal(r.valeurs.length,0);assert.deepEqual(r.sansContact,[]);
});

test('EF09 refuse les bornes inversées et les critères sans correspondance avec le code 3',async()=>{
  const b=await chargerBase(data);const out=path.join(tmp,'ef09-erreur.svg');
  await assert.rejects(()=>genererChronologie(b,{sortie:out,prospects:['Snok Jim'],depuis:parserDateFr('02/01/2025'),jusqua:parserDateFr('01/01/2025')}),e=>e.code===3);
  await assert.rejects(()=>genererChronologie(b,{sortie:out,prospects:['inconnu']}),e=>e.code===3&&/E14/.test(e.message));
});

test('EF09 protège un fichier existant et refuse les extensions non reconnues',async()=>{
  const b=await chargerBase(data);const out=path.join(tmp,'ef09-existant.svg');await fs.writeFile(out,'conserver');
  await assert.rejects(()=>genererChronologie(b,{sortie:out,prospects:['Snok Jim']}),e=>e.code===3&&/E12/.test(e.message));
  assert.equal(await fs.readFile(out,'utf8'),'conserver');
  await assert.rejects(()=>genererChronologie(b,{sortie:path.join(tmp,'ef09.png'),prospects:['Snok Jim']}),e=>e.code===3&&/E13/.test(e.message));
});

test('EF09 CLI accepte nom, prénom et email, filtre une entreprise, et renvoie les codes attendus',async()=>{
  const cli=path.resolve(ici,'../src/index.mjs');
  const run=args=>spawnSync(process.execPath,[cli,...args],{cwd:path.dirname(ici),encoding:'utf8'});
  const email=run(['chronologie',data,'--prospect','fduchemin@staps.eu','--sortie',path.join(tmp,'cli-email.svg'),'--forcer']);
  assert.equal(email.status,1);assert.match(email.stdout,/AVERTISSEMENT A02/);assert.match(email.stdout,/AVERTISSEMENT A04/);assert.equal((email.stdout.match(/Duchemin Frederic/g)||[]).length,2);
  const company=run(['chronologie',data,'--entreprise','Sodexim','--sortie',path.join(tmp,'cli-sodexim.html'),'--forcer']);
  assert.equal(company.status,1);assert.match(company.stdout,/A08 - Snok Jim/);assert.match(company.stdout,/Smith Dan/);
  const absent=run(['chronologie',data,'--sortie',path.join(tmp,'cli-absent.svg')]);assert.equal(absent.status,3);
  const none=run(['chronologie',data,'--prospect','inconnu','--sortie',path.join(tmp,'cli-none.svg')]);assert.equal(none.status,3);assert.match(none.stderr,/E14/);
  const ext=run(['chronologie',data,'--prospect','Snok Jim','--sortie',path.join(tmp,'cli-bad.png')]);assert.equal(ext.status,3);assert.match(ext.stderr,/E13/);
});
