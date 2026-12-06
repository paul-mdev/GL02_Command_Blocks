import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chargerBase } from '../src/core/chargerBase.mjs';
import { analyserCoordination } from '../src/core/coordination.mjs';

const ici = path.dirname(fileURLToPath(import.meta.url));
const racine = path.resolve(ici, '..');
const data = path.join(racine, 'data_SujetB');

test('EF07 retrouve Frederic Duchemin dans deux domaines et les contacts espacés de deux jours', async () => {
  const base = await chargerBase(data);
  const rapport = analyserCoordination(base);
  assert.equal(rapport.fenetre, 30);
  assert.equal(rapport.multiDomaines.length, 1);
  assert.match(rapport.multiDomaines[0].libelle, /Duchemin Frederic \(Staps\)/);
  assert.deepEqual(new Set(rapport.multiDomaines[0].domaines), new Set([
    'Portiques de sécurité', 'Imprimante Multifonction & Photocopieur'
  ]));
  assert.ok(rapport.contactsRapproches.some(c => c.jours === 2 && /Duchemin Frederic/.test(c.personneA + c.personneB)));
});

test('EF07 signale une entreprise suivie par plusieurs interlocuteurs', async () => {
  const base = await chargerBase(data);
  const rapport = analyserCoordination(base);
  const sodexim = rapport.multiInterlocuteurs.find(g => g.libelle === 'Sodexim');
  assert.ok(sodexim);
  assert.deepEqual(new Set(sodexim.personnes.map(p => p.nom)), new Set([
    'Smith Dan (Sodexim)', 'Snok Jim (Sodexim)'
  ]));
});

test('EF07 ne rapproche pas deux personnes sur leur seul numéro de téléphone', async () => {
  const base = await chargerBase(data);
  const rapport = analyserCoordination(base);
  assert.ok(!rapport.multiDomaines.some(g => /Alberti|Parc Marie/.test(g.libelle)));
  assert.ok(!rapport.multiInterlocuteurs.some(g => /ClearWater|OpenClose/.test(g.libelle)));
});

test('EF07 applique strictement la fenêtre et refuse une valeur négative ou fractionnaire', async () => {
  const base = await chargerBase(data);
  assert.equal(analyserCoordination(base, { fenetre: 2 }).contactsRapproches.length, 0);
  assert.ok(analyserCoordination(base, { fenetre: 3 }).contactsRapproches.some(c => c.jours === 2));
  assert.throws(() => analyserCoordination(base, { fenetre: -1 }), e => e.code === 3);
  assert.throws(() => analyserCoordination(base, { fenetre: 1.5 }), e => e.code === 3);
});

test('EF07 prépare le rapport sans modifier la base chargée', async () => {
  const base = await chargerBase(data);
  const avant = structuredClone(base);
  analyserCoordination(base);
  assert.deepEqual(base, avant);
});

test('EF07 CLI affiche les trois sections et refuse une fenêtre invalide', () => {
  const cli = path.join(racine, 'src/index.mjs');
  const run = args => spawnSync(process.execPath, [cli, ...args], { cwd: racine, encoding: 'utf8' });
  const resultat = run(['coordination', data]);
  assert.equal(resultat.status, 1); // Les anomalies connues de la base de référence restent signalées.
  assert.match(resultat.stdout, /Personnes démarchées dans plusieurs domaines/);
  assert.match(resultat.stdout, /Entreprises démarchées via plusieurs interlocuteurs/);
  assert.match(resultat.stdout, /Contacts rapprochés/);
  assert.match(resultat.stdout, /Duchemin Frederic/);
  assert.match(resultat.stdout, /Sodexim/);
  const invalide = run(['coordination', data, '--fenetre', '-2']);
  assert.equal(invalide.status, 3);
  assert.match(invalide.stderr, /--fenetre doit être/);
});
