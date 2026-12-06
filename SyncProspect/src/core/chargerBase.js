import fs from 'node:fs/promises';
import path from 'node:path';

export function normaliser(texte = '') {
  return String(texte).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function dateDepuisTexte(jj, mm, aa) {
  const annee = Number(aa.length === 2 ? `20${aa}` : aa);
  const date = new Date(Date.UTC(annee, Number(mm) - 1, Number(jj)));
  if (date.getUTCFullYear() !== annee || date.getUTCMonth() !== Number(mm) - 1 || date.getUTCDate() !== Number(jj)) return null;
  return date;
}

export function parserDateFr(texte) {
  const m = String(texte).trim().match(/^(\d{2})\/(\d{2})\/(\d{2}|\d{4})$/);
  return m ? dateDepuisTexte(m[1], m[2], m[3]) : null;
}

function lireRemarques(texte) {
  if (!texte.trim()) return [];
  return texte.split(/;\s*/).map((element) => {
    const m = element.trim().match(/^(\d{2}\/\d{2}\/\d{2,4})\s*[:-]\s*(.*)$/);
    if (!m) return null;
    const date = parserDateFr(m[1]);
    return date ? { date, dateTexte: m[1], texte: m[2].trim() } : null;
  }).filter(Boolean);
}

function parserContenu(contenu, fichier) {
  const lignes = contenu.replace(/^\uFEFF/, '').split(/\r?\n/);
  const domaines = [];
  let domaine = null;
  let courant = null;
  const prospects = [];
  const anomalies = [];
  let debutFiche = null;
  const terminer = () => {
    if (!courant) return;
    courant.domaine = domaine;
    courant.historique = lireRemarques(courant.Remarque ?? '');
    delete courant.Remarque;
    for (const champ of ['Téléphone1', 'Téléphone2']) {
      const telephone = courant[champ] ?? '';
      if (telephone && !/^0\d{9}$/.test(telephone)) {
        anomalies.push({ fichier, ligne: courant.lignes[champ] ?? debutFiche, code: 'A02', message: `${champ} invalide (${telephone}) pour ${courant.Nom} ${courant['Prénom'] ?? ''}.` });
        courant[champ] = '';
      }
    }
    if (courant.Nom && courant.Entreprise && (courant.Email || courant['Téléphone1'])) {
      prospects.push({ nom: courant.Nom, prenom: courant['Prénom'] ?? '', entreprise: courant.Entreprise,
        fonction: courant.Fonction ?? '', email: courant.Email ?? '', tel1: courant['Téléphone1'] ?? '',
        tel2: courant['Téléphone2'] ?? '', domaine, historique: courant.historique, fichier, ligne: debutFiche });
    }
    courant = null;
  };
  for (let numero = 0; numero < lignes.length; numero++) {
    const ligne = lignes[numero];
    if (ligne.trim() === 'END') { terminer(); continue; }
    const entete = ligne.match(/^###\s*Domaine\s*:\s*(.*?)\s*$/);
    if (entete) { terminer(); domaine = entete[1]; if (!domaines.some(d => normaliser(d) === normaliser(domaine))) domaines.push(domaine); continue; }
    const champ = ligne.match(/^([^:]+):\s*(.*)$/);
    if (!champ || !domaine) continue;
    const cle = champ[1].trim();
    if (cle === 'Nom') { terminer(); courant = { lignes: {} }; debutFiche = numero + 1; }
    if (courant) { courant[cle] = champ[2].trim(); courant.lignes[cle] = numero + 1; }
  }
  terminer();
  return { domaines, prospects, anomalies };
}

async function trouverFichiersBP(repertoire) {
  const resultats = [];
  async function parcourir(dir) {
    const entrees = await fs.readdir(dir, { withFileTypes: true });
    for (const entree of entrees) {
      const chemin = path.join(dir, entree.name);
      if (entree.isDirectory()) await parcourir(chemin);
      else if (entree.isFile() && entree.name.toLowerCase().endsWith('.bp')) resultats.push(chemin);
    }
  }
  await parcourir(repertoire);
  return resultats.sort();
}

export async function chargerBase(repertoire) {
  const fichiers = await trouverFichiersBP(repertoire);
  if (!fichiers.length) throw new Error(`Aucun fichier .bp trouvé dans : ${repertoire}`);
  const domaines = [];
  const prospects = [];
  const anomalies = [];
  for (const fichier of fichiers) {
    const contenu = await fs.readFile(fichier, 'utf8');
    const resultat = parserContenu(contenu, fichier);
    anomalies.push(...resultat.anomalies);
    for (const d of resultat.domaines) if (!domaines.some(x => normaliser(x) === normaliser(d))) domaines.push(d);
    prospects.push(...resultat.prospects);
  }
  const groupes = new Map();
  for (const prospect of prospects) {
    const cle = `${normaliser(prospect.domaine)}|${cleProspect(prospect)}`;
    if (!groupes.has(cle)) groupes.set(cle, []);
    groupes.get(cle).push(prospect);
  }
  for (const groupe of groupes.values()) {
    if (groupe.length < 2) continue;
    const p = groupe[1];
    anomalies.push({ fichier: p.fichier, ligne: p.ligne, code: 'A04', message: `Fiche en doublon pour ${p.nom} ${p.prenom} dans le domaine ${p.domaine} (${groupe.length} occurrences).` });
  }
  for (const prospect of prospects) delete prospect.ligne;
  return { domaines, prospects, anomalies };
}

export function cleProspect(p) {
  return p.email.trim() ? normaliser(p.email) : `${normaliser(p.nom)}|${normaliser(p.prenom)}|${normaliser(p.entreprise)}`;
}

export function dedoublonner(prospects) {
  const resultat = [];
  const index = new Map();
  for (const p of prospects) {
    const cle = `${normaliser(p.domaine)}|${cleProspect(p)}`;
    if (!index.has(cle)) {
      const copie = { ...p, historique: [...p.historique] };
      index.set(cle, copie); resultat.push(copie);
    } else {
      const existant = index.get(cle);
      const dateExistante = existant.historique.at(-1)?.date ?? new Date(0);
      const dateNouvelle = p.historique.at(-1)?.date ?? new Date(0);
      const plusRecent = dateNouvelle > dateExistante;
      const fusion = new Map();
      for (const r of [...existant.historique, ...p.historique]) fusion.set(`${r.date.toISOString()}|${r.texte}`, r);
      existant.historique = [...fusion.values()].sort((a,b) => a.date - b.date);
      if (plusRecent) Object.assign(existant, { nom:p.nom, prenom:p.prenom, entreprise:p.entreprise, fonction:p.fonction, email:p.email, tel1:p.tel1, tel2:p.tel2 });
    }
  }
  return resultat;
}
