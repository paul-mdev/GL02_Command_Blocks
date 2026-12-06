import fs from 'node:fs/promises';
import path from 'node:path';
import vega from 'vega';
import vegaLite from 'vega-lite';
import { normaliser, parserDateFr, dedoublonner } from './chargerBase.mjs';

const ORDRE = ['< 6 mois', '6 à 12 mois', '1 à 2 ans', '> 2 ans', 'aucun contact daté'];
const COULEURS = ['#14532d', '#16a34a', '#eab308', '#f97316', '#9ca3af'];
const formatDate = d => `${String(d.getUTCDate()).padStart(2,'0')}/${String(d.getUTCMonth()+1).padStart(2,'0')}/${d.getUTCFullYear()}`;
const ajouterMois = (date, mois) => { const d = new Date(date); d.setUTCMonth(d.getUTCMonth() - mois); return d; };
function classeAnciennete(dateContact, reference) {
  if (!dateContact) return 'aucun contact daté';
  if (dateContact > ajouterMois(reference, 6)) return '< 6 mois';
  if (dateContact > ajouterMois(reference, 12)) return '6 à 12 mois';
  if (dateContact > ajouterMois(reference, 24)) return '1 à 2 ans';
  return '> 2 ans';
}
function verifierSortie(sortie, forcer) {
  const ext = path.extname(sortie).toLowerCase();
  if (!['.html','.svg'].includes(ext)) throw Object.assign(new Error('E13 - Extension de sortie non reconnue (utiliser .html ou .svg).'), { code:3 });
  return fs.access(sortie).then(() => { if (!forcer) throw Object.assign(new Error('E12 - Le fichier de sortie existe déjà. Utilisez --forcer pour le remplacer.'), {code:3}); }).catch(e => { if (e.code !== 'ENOENT' && e.code !== 3) throw e; if (e.code === 3) throw e; });
}
async function ecrireGraphique(spec, sortie, titre, forcer) {
  await verifierSortie(sortie, forcer);

  const creerSVG = async () => {
    const runtime = vega.parse(vegaLite.compile(spec).spec);
    const view = new vega.View(runtime, { renderer: 'none' });
    try {
      const svg = await view.toSVG();
      // Vega's static SVG exposes tooltip contents as aria-labels. A <title>
      // makes the same content available as a native hover tooltip in browsers.
      return svg.replace(/<([a-z][a-z0-9:-]*)([^>]*\baria-label="([^"]*)"[^>]*)\/>/gi,
        (_match, tag, attributes, label) => `<${tag}${attributes}><title>${label}</title></${tag}>`);
    } finally {
      await view.finalize();
    }
  };

  if (path.extname(sortie).toLowerCase() === '.svg') {
    await fs.writeFile(sortie, await creerSVG(), 'utf8');
  } else {
    const svg = await creerSVG();
    const html = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${titre}</title>
<style>
  body { margin: 0; padding: 1rem; color: #222; font: 16px system-ui, sans-serif; }
  main { max-width: 100%; overflow-x: auto; }
  figure { margin: 0; }
  figure > svg { display: block; max-width: 100%; height: auto; }
</style>
</head>
<body>
<main><figure aria-label="${titre}">${svg}</figure></main>
</body>
</html>`;
    await fs.writeFile(sortie, html, 'utf8');
  }
}
export async function genererVueSecteurs(base, { sortie, dateRef = new Date(), forcer = false }) {
  const uniques = dedoublonner(base.prospects);
  const donnees = [];
  const resume = [];
  for (const domaine of base.domaines) {
    const ps = uniques.filter(p => normaliser(p.domaine) === normaliser(domaine));
    const dernieres = ps.map(p => p.historique.at(-1)?.date).filter(Boolean).sort((a,b)=>b-a);
    const groupes = new Map();
    for (const p of ps) {
      const anciennete = classeAnciennete(p.historique.at(-1)?.date ?? null, dateRef);
      if (!groupes.has(anciennete)) groupes.set(anciennete, []);
      groupes.get(anciennete).push(`${p.nom} ${p.prenom}`.trim());
    }
    if (ps.length === 0) groupes.set('aucun contact daté', []);
    for (const [anciennete, noms] of groupes) {
      donnees.push({ domaine, anciennete, count:noms.length, prospects:noms.join(', ') || 'Aucun prospect' });
    }
    resume.push({ domaine, nombre:ps.length, dernierContact:dernieres[0] ? formatDate(dernieres[0]) : 'Aucun contact daté' });
  }
  resume.sort((a,b)=>b.nombre-a.nombre || a.domaine.localeCompare(b.domaine,'fr'));
  const spec = { $schema:'https://vega.github.io/schema/vega-lite/v5.json', title:`Vue d'ensemble par secteur — référence au ${formatDate(dateRef)}`,
    width:600, height:{step:34}, data:{values:donnees}, mark:{type:'bar'}, encoding:{
      y:{field:'domaine',type:'nominal',sort:resume.map(x=>x.domaine),title:null,axis:{labelLimit:500}},
      x:{field:'count',type:'quantitative',title:'Nombre de prospects',stack:'zero',axis:{tickCount:4,format:'.0f'}},
      color:{field:'anciennete',type:'ordinal',sort:ORDRE,scale:{domain:ORDRE,range:COULEURS},legend:{values:ORDRE},title:'Ancienneté du dernier contact',titleLimit:600},
      tooltip:[{field:'domaine',title:'Domaine'},{field:'anciennete',title:'Ancienneté'},{field:'count',type:'quantitative',title:'Nombre'},{field:'prospects',title:'Prospects'}]
    }, config:{axis:{labelFontSize:12,titleFontSize:13},view:{stroke:null}} };
  if (!uniques.length) spec.subtitle = 'Aucun prospect';
  if (!donnees.length) { spec.data.values = [{message:'Aucun prospect'}]; spec.width=600; spec.height=60; spec.mark={type:'text',fontSize:20}; spec.encoding={text:{field:'message'}}; }
  await ecrireGraphique(spec, sortie, spec.title, forcer);
  return resume;
}

function equivalent(a,b) { return normaliser(a.email) ? normaliser(a.email)===normaliser(b.email) : normaliser(a.nom)===normaliser(b.nom)&&normaliser(a.prenom)===normaliser(b.prenom)&&normaliser(a.entreprise)===normaliser(b.entreprise); }
function correspond(p, critere) {
  const c=normaliser(critere);
  return normaliser(p.email)===c || (normaliser(`${p.nom} ${p.prenom}`)===c || normaliser(`${p.prenom} ${p.nom}`)===c) || normaliser(p.nom)===c || normaliser(p.prenom)===c;
}
export async function genererChronologie(base, { sortie, prospects = [], entreprises = [], depuis = null, jusqua = null, forcer = false }) {
  if (!prospects.length && !entreprises.length) throw Object.assign(new Error('Aucun critère fourni : utilisez --prospect ou --entreprise.'),{code:3});
  if (depuis && jusqua && depuis > jusqua) throw Object.assign(new Error('Bornes incohérentes : --depuis doit être antérieur ou égal à --jusqua.'),{code:3});
  const selection=base.prospects.filter(p=>prospects.some(c=>correspond(p,c)) || entreprises.some(e=>normaliser(p.entreprise)===normaliser(e)));
  if (!selection.length) throw Object.assign(new Error('E14 - Aucun prospect ne correspond aux critères.'),{code:3});
  const groupes=[];
  for (const p of selection) {
    let g=groupes.find(x=>equivalent(x,p));
    if (!g) { g={...p, domaines:new Set(), remarques:[], aContactDate:false}; groupes.push(g); }
    if (p.historique.length) g.aContactDate=true;
    g.domaines.add(p.domaine);
    for (const r of p.historique) if ((!depuis||r.date>=depuis)&&(!jusqua||r.date<=jusqua)) {
      if (!g.remarques.some(x=>x.date.getTime()===r.date.getTime()&&x.domaine===p.domaine&&x.texte===r.texte)) g.remarques.push({...r,domaine:p.domaine});
    }
  }
  const valeurs=[];
  for (const g of groupes) for (const r of g.remarques) valeurs.push({ personne:`${g.nom} ${g.prenom} (${g.entreprise})`, date:r.date.toISOString(), domaine:r.domaine, remarque:r.texte });
  valeurs.sort((a,b)=>new Date(a.date)-new Date(b.date));
  const instants=valeurs.map(v=>Date.parse(v.date));
  const domaineDates=instants.length ? [new Date(Math.min(...instants)-86400000).toISOString(),new Date(Math.max(...instants)+86400000).toISOString()] : null;
  const sansContact=groupes.filter(g=>!g.aContactDate).map(g=>`${g.nom} ${g.prenom} (${g.entreprise}) — aucun contact daté`);
  const subtitle=sansContact.length ? sansContact.join(' ; ') : undefined;
  const spec={$schema:'https://vega.github.io/schema/vega-lite/v5.json',title:'Chronologie des contacts',width:800,height:{step:42},data:{values:valeurs},mark:{type:'point',filled:true,size:100},encoding:{
    x:{field:'date',type:'temporal',title:'Date du contact',axis:{format:'%d/%m/%Y',tickCount:3},...(domaineDates?{scale:{domain:domaineDates}}:{})},
      y:{field:'personne',type:'nominal',title:null,sort:groupes.map(g=>`${g.nom} ${g.prenom} (${g.entreprise})`),axis:{labelLimit:500,grid:true,gridDash:[1,4]}},
    color:{field:'domaine',type:'nominal',title:'Domaine',legend:{labelLimit:500,titleLimit:500}},shape:{field:'domaine',type:'nominal',title:'Domaine',legend:{labelLimit:500,titleLimit:500}},
    tooltip:[{field:'personne',title:'Prospect'},{field:'date',type:'temporal',title:'Date',format:'%d/%m/%Y'},{field:'domaine',title:'Domaine'},{field:'remarque',title:'Remarque'}]
  },config:{view:{stroke:null}}};
  if (subtitle) spec.subtitle=subtitle;
  if (!valeurs.length) {
    spec.data.values=groupes.map(g=>({message:`${g.nom} ${g.prenom} (${g.entreprise}) — ${g.aContactDate?'aucun contact dans la période':'aucun contact daté'}`}));
    spec.width=800; spec.height=Math.max(40,groupes.length*28); spec.mark={type:'text',fontSize:16,align:'left'}; spec.encoding={text:{field:'message'}};
  }
  await ecrireGraphique(spec,sortie,spec.title,forcer);
  return { valeurs, sansContact };
}
export { parserDateFr };
