import { cleProspect, dedoublonner, normaliser } from './chargerBase.mjs';

const JOUR_MS = 24 * 60 * 60 * 1000;
const nomComplet = p => `${p.nom} ${p.prenom}`.trim();
const entitePersonne = p => `${nomComplet(p)} (${p.entreprise})`;

function groupesPar(prospects, cle) {
  const groupes = new Map();
  for (const p of prospects) {
    const valeur = cle(p);
    if (!valeur) continue;
    if (!groupes.has(valeur)) groupes.set(valeur, []);
    groupes.get(valeur).push(p);
  }
  return [...groupes.values()];
}

function personnesDistinctes(prospects) {
  const resultat = new Map();
  for (const p of prospects) {
    const cle = cleProspect(p);
    if (!resultat.has(cle)) resultat.set(cle, []);
    resultat.get(cle).push(p);
  }
  return [...resultat.values()];
}

function commerciauxDe(p) {
  const noms = [...(Array.isArray(p.commerciaux) ? p.commerciaux : []), p.commercial].filter(Boolean);
  return [...new Set(noms)];
}

function ajouterCommerciaux(groupes) {
  return groupes.map(g => ({ ...g, commerciaux: [...new Set(g.prospects.flatMap(commerciauxDe))] }));
}

function trouverContactsRapproches(groupes, fenetre) {
  const resultats = [];
  const dejaVus = new Set();
  for (const groupe of groupes) {
    const prospects = groupe.prospects;
    for (let i = 0; i < prospects.length; i++) {
      for (let j = i + 1; j < prospects.length; j++) {
        const a = prospects[i];
        const b = prospects[j];
        const memeProspect = cleProspect(a) === cleProspect(b) && normaliser(a.domaine) === normaliser(b.domaine);
        if (memeProspect) continue;
        for (const ra of a.historique) for (const rb of b.historique) {
          const ecartMs = Math.abs(ra.date.getTime() - rb.date.getTime());
          const jours = Math.round(ecartMs / JOUR_MS);
          if (jours < fenetre) {
            const identiteA = `${normaliser(a.domaine)}|${cleProspect(a)}`;
            const identiteB = `${normaliser(b.domaine)}|${cleProspect(b)}`;
            const coteA = `${identiteA}|${ra.date.toISOString()}|${ra.texte}`;
            const coteB = `${identiteB}|${rb.date.toISOString()}|${rb.texte}`;
            const clePaire = [coteA, coteB].sort().join('||');
            if (dejaVus.has(clePaire)) continue;
            dejaVus.add(clePaire);
            resultats.push({
            groupe: groupe.libelle,
            type: groupe.type,
            personneA: entitePersonne(a), domaineA: a.domaine, dateA: ra.date, remarqueA: ra.texte,
            personneB: entitePersonne(b), domaineB: b.domaine, dateB: rb.date, remarqueB: rb.texte,
            jours,
            commerciaux: [...new Set([...commerciauxDe(a), ...commerciauxDe(b)])]
            });
          }
        }
      }
    }
  }
  return resultats.sort((a, b) => a.jours - b.jours || a.dateA - b.dateA || a.dateB - b.dateB);
}

/** Prépare le rapport EF07 sans modifier les prospects ni écrire de fichier. */
export function analyserCoordination(base, { fenetre = 30 } = {}) {
  if (!Number.isInteger(fenetre) || fenetre < 0) {
    throw Object.assign(new Error('La fenêtre doit être un nombre entier positif ou nul.'), { code: 3 });
  }

  // Les doublons d'un même prospect et d'un même domaine ne sont pas des
  // sollicitations distinctes ; on les fusionne en mémoire uniquement.
  const prospects = dedoublonner(base.prospects);
  const groupesPersonne = groupesPar(prospects, cleProspect);
  const multiDomaines = groupesPersonne
    .map(g => ({
      type: 'personne multi-domaines',
      prospects: g,
      libelle: entitePersonne(g[0]),
      domaines: [...new Map(g.map(p => [normaliser(p.domaine), p.domaine])).values()]
    }))
    .filter(g => g.domaines.length >= 2);

  const groupesEntreprise = groupesPar(prospects, p => normaliser(p.entreprise));
  const multiInterlocuteurs = groupesEntreprise
    .map(g => {
      const personnes = personnesDistinctes(g);
      return {
        type: 'entreprise multi-interlocuteurs',
        prospects: g,
        libelle: g[0].entreprise,
        personnes: personnes.map(ps => ({
          nom: entitePersonne(ps[0]),
          domaines: [...new Map(ps.map(p => [normaliser(p.domaine), p.domaine])).values()],
          commerciaux: [...new Set(ps.flatMap(commerciauxDe))]
        }))
      };
    })
    .filter(g => g.personnes.length >= 2);

  const groupesSignales = [
    ...multiDomaines,
    ...multiInterlocuteurs
  ];
  const contactsRapproches = trouverContactsRapproches(groupesSignales, fenetre);

  return {
    fenetre,
    multiDomaines: ajouterCommerciaux(multiDomaines),
    multiInterlocuteurs: ajouterCommerciaux(multiInterlocuteurs),
    contactsRapproches
  };
}
