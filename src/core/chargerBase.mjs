import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const BpParser = require('../parser/BpParser.js');

export function normaliser(texte = '') {
  return String(texte).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

export function parserDateFr(texte) {
  const match = String(texte).trim().match(/^(\d{2})\/(\d{2})\/(\d{2}|\d{4})$/);
  if (!match) return null;
  const annee = Number(match[3].length === 2 ? `20${match[3]}` : match[3]);
  const date = new Date(Date.UTC(annee, Number(match[2]) - 1, Number(match[1])));
  return date.getUTCFullYear() === annee && date.getUTCMonth() === Number(match[2]) - 1 && date.getUTCDate() === Number(match[1]) ? date : null;
}

function historiqueDepuisRemarque(remarque) {
  if (!remarque) return [];
  return String(remarque).split(/;\s*/).flatMap((element) => {
    const match = element.trim().match(/^(\d{2}\/\d{2}\/\d{2,4})\s*[:-]\s*(.*)$/);
    const date = match && parserDateFr(match[1]);
    return date ? [{ date, dateTexte: match[1], texte: match[2].trim() }] : [];
  });
}

export async function chargerBase(repertoire) {
  const analyseur = new BpParser();
  const resultat = await analyseur.load([repertoire]);
  if (resultat.anomalies.some((anomalie) => anomalie.code === 'E01')) {
    const erreur = new Error(resultat.anomalies.filter((a) => a.code === 'E01').map((a) => a.message).join('\n'));
    erreur.code = 3;
    throw erreur;
  }
  return {
    domaines: [...analyseur.domains],
    prospects: resultat.prospects.map((p) => ({
      nom: p.name, prenom: p.firstName, entreprise: p.company, fonction: p.role,
      email: p.email, tel1: p.phone1, tel2: p.phone2, domaine: p.domain,
      historique: historiqueDepuisRemarque(p.remark), fichier: p.source?.file, ligne: p.source?.line,
      commerciaux: []
    })),
    anomalies: resultat.anomalies.map((a) => ({ fichier: a.file, ligne: a.line, code: a.code, message: a.message, severity: a.severity }))
  };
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
      index.set(cle, copie);
      resultat.push(copie);
      continue;
    }
    const existant = index.get(cle);
    const dateExistante = existant.historique.at(-1)?.date ?? new Date(0);
    const dateNouvelle = p.historique.at(-1)?.date ?? new Date(0);
    const fusion = new Map();
    for (const remarque of [...existant.historique, ...p.historique]) fusion.set(`${remarque.date.toISOString()}|${remarque.texte}`, remarque);
    existant.historique = [...fusion.values()].sort((a, b) => a.date - b.date);
    if (dateNouvelle > dateExistante) Object.assign(existant, {
      nom: p.nom, prenom: p.prenom, entreprise: p.entreprise, fonction: p.fonction,
      email: p.email, tel1: p.tel1, tel2: p.tel2
    });
  }
  return resultat;
}
