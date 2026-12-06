import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cli = path.join(racine, 'src/index.mjs');

async function baseTemporaire(contenu) {
  const dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'syncprospect-ef-check-'));
  await fs.writeFile(path.join(dossier, 'prosp_1.bp'), contenu, 'utf8');
  return dossier;
}

function lancer(args) {
  return spawnSync(process.execPath, [cli, ...args], { cwd: racine, encoding: 'utf8' });
}

test('EF08 classe une base sans prospect en A06 et conserve une visualisation exploitable', async t => {
  const base = await baseTemporaire('### Domaine : Vide\nEND');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const sortie = path.join(os.tmpdir(), `syncprospect-empty-${process.pid}.svg`);
  t.after(() => fs.rm(sortie, { force: true }));
  const resultat = lancer(['vue-secteurs', base, '--sortie', sortie, '--date-ref', '03/11/2026']);
  assert.equal(resultat.status, 1);
  assert.match(resultat.stdout, /A06 - Aucun prospect/);
  assert.match(await fs.readFile(sortie, 'utf8'), /Aucun prospect/);
});

test('EF09 signale A08 et retourne le code avertissement pour un prospect sans contact daté', async t => {
  const base = await baseTemporaire([
    '### Domaine : Test',
    'Nom : Personne',
    'Prénom : Seule',
    'Entreprise : Exemple',
    'Fonction :',
    'Email : seule@example.fr',
    'Téléphone1 :',
    'Téléphone2 :',
    'Remarque :',
    'END'
  ].join('\n'));
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const sortie = path.join(os.tmpdir(), `syncprospect-a08-${process.pid}.svg`);
  t.after(() => fs.rm(sortie, { force: true }));
  const resultat = lancer(['chronologie', base, '--prospect', 'Personne Seule', '--sortie', sortie]);
  assert.equal(resultat.status, 1);
  assert.match(resultat.stdout, /A08 - Personne Seule/);
  assert.match(await fs.readFile(sortie, 'utf8'), /aucun contact daté/);
});
