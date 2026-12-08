import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { importerVcf } = require('../src/importer/VcfImporter.js');
const BpParser = require('../src/parser/BpParser.js');
const ici = path.dirname(fileURLToPath(import.meta.url));
const racine = path.resolve(ici, '..');

async function baseTemporaire(t) {
	const base = await fs.mkdtemp(path.join(os.tmpdir(), 'syncprospect-ef02-'));
	const domaine = path.join(base, 'DomaineA');
	await fs.mkdir(domaine);
	const bp = path.join(domaine, 'prosp_1.bp');
	await fs.writeFile(bp, [
		'### Domaine: Domaine A',
		'END'
	].join('\r\n'), 'utf8');
	t.after(() => fs.rm(base, { recursive: true, force: true }));
	return { base, bp };
}

async function vcfTemporaire(t, cards) {
	const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'syncprospect-ef02-vcf-'));
	const file = path.join(directory, 'contacts.vcf');
	await fs.writeFile(file, cards.join('\r\n'), 'utf8');
	t.after(() => fs.rm(directory, { recursive: true, force: true }));
	return file;
}

function card({ name = 'Doe', firstName = 'Jane', company = 'Example Ltd', email = 'jane@example.fr',
	phone = '+33612345678', secondPhone = '', category = 'domaine a', note = '' } = {}) {
	return [
		'BEGIN:VCARD',
		'VERSION:4.0',
		`FN:${firstName} ${name}`,
		`N:${name};${firstName};;;`,
		`ORG:${company}`,
		`EMAIL;TYPE=work:${email}`,
		`TEL;VALUE=uri;TYPE=work;PREF=1:tel:${phone}`,
		...(secondPhone ? [`TEL;VALUE=uri;TYPE=work;PREF=2:tel:${secondPhone}`] : []),
		...(note ? [`NOTE:${note}`] : []),
		`CATEGORIES:${category}`,
		'END:VCARD'
	].join('\r\n');
}

function existingBp({ name = 'Doe', firstName = 'Jane', company = 'Example Ltd',
	email = 'jane@example.fr', phone = '0612345678', remark = '12/09/24 - Ancien contact' } = {}) {
	return [
		'### Domaine: Domaine A',
		`Nom: ${name}`,
		`Prénom: ${firstName}`,
		`Entreprise: ${company}`,
		'Fonction: Ancienne fonction',
		`Email: ${email}`,
		`Téléphone1: ${phone}`,
		'Téléphone2:',
		`Remarque: ${remark}`,
		'END'
	].join('\r\n');
}

test('EF02 importe les catégories reconnues, convertit les champs et journalise', async t => {
	const { base, bp } = await baseTemporaire(t);
	const file = await vcfTemporaire(t, [card({ note: 'Prise de contact' })]);

	const result = await importerVcf({ file, base, commercial: 'Durand', auto: true });

	assert.equal(result.read, 1);
	assert.equal(result.candidates, 1);
	assert.equal(result.added, 1);
	assert.equal(result.merged, 0);
	assert.equal(result.rejected, 0);
	const parsed = await new BpParser().load([base]);
	const imported = parsed.prospects[0];
	assert.equal(imported.domain, 'Domaine A');
	assert.equal(imported.phone1, '0612345678');
	assert.match(imported.remark, /^\d{2}\/\d{2}\/\d{2} - Prise de contact$/);
	const journal = await fs.readFile(path.join(base, 'journal_imports.txt'), 'utf8');
	assert.match(journal, /;Durand;contacts\.vcf;1;1;0;0\r?\n$/);
	assert.equal((await fs.readdir(path.dirname(bp))).filter(name => name.endsWith('.bak')).length, 1);
});

test('EF02 crée une fiche par domaine reconnu dans CATEGORIES', async t => {
	const { base } = await baseTemporaire(t);
	const secondDomain = path.join(base, 'DomaineB');
	await fs.mkdir(secondDomain);
	await fs.writeFile(path.join(secondDomain, 'prosp_1.bp'), '### Domaine: Domaine B\r\nEND', 'utf8');
	const file = await vcfTemporaire(t, [card({ category: 'domaine a,Domaine B' })]);

	const result = await importerVcf({ file, base, commercial: 'Durand', auto: true });

	assert.equal(result.candidates, 2);
	assert.equal(result.added, 2);
	assert.equal((await new BpParser().load([base])).prospects.length, 2);
});

test('EF02 fusionne automatiquement et conserve les remarques existantes', async t => {
	const { base, bp } = await baseTemporaire(t);
	await fs.writeFile(bp, existingBp(), 'utf8');
	const file = await vcfTemporaire(t, [card({
		note: '10/09/25 - Suivi récent',
		phone: '+33698765432'
	})]);

	const result = await importerVcf({ file, base, commercial: 'Durand', auto: true });

	assert.equal(result.added, 0);
	assert.equal(result.merged, 1);
	const parsed = await new BpParser().load([base]);
	assert.equal(parsed.prospects.length, 1);
	assert.equal(parsed.prospects[0].phone1, '0698765432');
	assert.match(parsed.prospects[0].remark, /12\/09\/24 - Ancien contact/);
	assert.match(parsed.prospects[0].remark, /10\/09\/25 - Suivi récent/);
	assert.equal((await fs.readdir(path.dirname(bp))).filter(name => name.endsWith('.bak')).length, 1);
});

test('EF02 conserve un domaine dans un fichier vidé après fusion inter-fichiers', async t => {
	const { base, bp } = await baseTemporaire(t);
	const secondFile = path.join(path.dirname(bp), 'prosp_2.bp');
	await fs.writeFile(bp, existingBp(), 'utf8');
	await fs.writeFile(secondFile, existingBp(), 'utf8');
	const file = await vcfTemporaire(t, [card({ note: '10/09/25 - Suivi récent' })]);

	const result = await importerVcf({ file, base, commercial: 'Durand', auto: true });

	assert.equal(result.merged, 1);
	const parser = new BpParser();
	const parsed = await parser.load([base]);
	assert.equal(parsed.prospects.length, 1);
	assert.equal(parsed.domainCount, 1);
	assert.equal(parser.domainFiles.get('Domaine A').length, 2);
	assert.equal(parsed.anomalies.length, 0);
});

test('EF02 laisse choisir une fusion interactive via le callback de résolution', async t => {
	const { base, bp } = await baseTemporaire(t);
	await fs.writeFile(bp, existingBp(), 'utf8');
	const file = await vcfTemporaire(t, [card({ note: '10/09/25 - Suivi récent' })]);
	let promptCount = 0;

	const result = await importerVcf({
		file,
		base,
		commercial: 'Durand',
		simulation: true,
		resolveDuplicate: async (group, suggested) => {
			promptCount++;
			assert.equal(group.length, 2);
			assert.equal(suggested, 1);
			return 0;
		}
	});

	assert.equal(promptCount, 1);
	assert.equal(result.merged, 1);
	assert.equal(result.added, 0);
});

test('EF02 conserve les doublons préexistants non concernés lors de la réécriture', async t => {
	const { base, bp } = await baseTemporaire(t);
	await fs.writeFile(bp, `${existingBp()}\r\n${existingBp()}`, 'utf8');
	const file = await vcfTemporaire(t, [card({
		name: 'Other',
		firstName: 'Alex',
		email: 'alex@example.fr'
	})]);

	const result = await importerVcf({ file, base, commercial: 'Durand', auto: true });

	assert.equal(result.added, 1);
	const parsed = await new BpParser().load([base]);
	assert.equal(parsed.prospects.length, 3);
	assert.equal(parsed.anomalies.filter(anomaly => anomaly.code === 'A04').length, 1);
});

test('EF02 utilise --domaine en repli et la simulation ne touche ni la base ni le journal', async t => {
	const { base, bp } = await baseTemporaire(t);
	const before = await fs.readFile(bp);
	const file = await vcfTemporaire(t, [card({ category: 'Inconnu' })]);

	const result = await importerVcf({
		file, base, commercial: 'Durand', defaultDomain: 'domaine a', auto: true, simulation: true
	});

	assert.equal(result.added, 1);
	assert.equal(result.rejected, 0);
	assert.deepEqual(await fs.readFile(bp), before);
	await assert.rejects(fs.access(path.join(base, 'journal_imports.txt')), { code: 'ENOENT' });
	assert.equal((await fs.readdir(path.dirname(bp))).some(name => name.endsWith('.bak')), false);
});

test('EF02 promeut un second téléphone valide si le premier est invalide et absent email', async t => {
	const { base } = await baseTemporaire(t);
	const file = await vcfTemporaire(t, [card({
		email: '',
		phone: '123',
		secondPhone: '+33698765432'
	})]);

	const result = await importerVcf({ file, base, commercial: 'Durand', auto: true });

	assert.equal(result.added, 1);
	const parsed = await new BpParser().load([base]);
	assert.equal(parsed.prospects[0].phone1, '0698765432');
	assert.equal(parsed.prospects[0].phone2, '');
	assert.equal(result.warnings.filter(warning => warning.code === 'A02').length, 1);
});

test('EF02 restaure la base si l’écriture du journal échoue', async t => {
	const { base, bp } = await baseTemporaire(t);
	const before = await fs.readFile(bp);
	const file = await vcfTemporaire(t, [card()]);
	await fs.mkdir(path.join(base, 'journal_imports.txt'));

	await assert.rejects(
		() => importerVcf({ file, base, commercial: 'Durand', auto: true }),
		error => error.code === 'E10'
	);

	assert.deepEqual(await fs.readFile(bp), before);
	assert.equal((await fs.stat(path.join(base, 'journal_imports.txt'))).isDirectory(), true);
});

test('EF02 rejette un contact sans domaine connu et poursuit après une carte vCard mal formée', async t => {
	const { base } = await baseTemporaire(t);
	const file = await vcfTemporaire(t, [
		'BEGIN:VCARD\r\nVERSION:2.1\r\nFN:Carte invalide\r\nEND:VCARD',
		card({ category: 'Domaine inconnu' })
	]);

	const result = await importerVcf({
		file, base, commercial: 'Durand', auto: true, simulation: true
	});

	assert.equal(result.read, 2);
	assert.equal(result.candidates, 2);
	assert.equal(result.added, 0);
	assert.equal(result.rejected, 2);
	assert.equal(result.rejectReasons.E08, 1);
	assert.equal(result.rejectReasons.E09, 1);
});

test('EF02 commande CLI accepte les options documentées', async t => {
	const { base } = await baseTemporaire(t);
	const file = await vcfTemporaire(t, [card()]);
	const cli = path.join(racine, 'src', 'caporalCli.js');
	const result = spawnSync(process.execPath, [
		cli, 'importer', file, '--base', base, '--commercial', 'Durand', '--auto', '--simulation'
	], { cwd: racine, encoding: 'utf8' });

	assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
	assert.match(result.stdout, /Ajouts : 1/);
	assert.match(result.stdout, /SIMULATION/);
});
