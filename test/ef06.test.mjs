import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const VcfExporter = require('../src/exporter/VcfExporter.js');
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const temp = path.join(os.tmpdir(), `syncprospect-ef06-${process.pid}`);

test.before(async () => fs.mkdir(temp, { recursive: true }));
test.after(async () => fs.rm(temp, { recursive: true, force: true }));

test('EF06 fusionne les domaines, garde les coordonnées les plus récentes et plie à 75 octets', async () => {
	const output = path.join(temp, 'fusion.vcf');
	const prospects = [
		{
			name: 'Duchemin', firstName: 'Frédéric', company: 'Staps', role: 'Directeur',
			email: 'fduchemin@staps.eu', phone1: '0612345678', phone2: '',
			remark: '12/09/24 - Premier contact', domain: 'Domaine A'
		},
		{
			name: 'Duchemin', firstName: 'Frédéric', company: 'Staps',
			role: 'Directeur général du développement international '.repeat(2),
			email: 'fduchemin@staps.eu', phone1: '0698765432', phone2: '0611223344',
			remark: '14/09/24 - Suivi récent', domain: 'Domaine B'
		}
	];
	const result = await new VcfExporter().export(prospects, output, { domains: ['Domaine A', 'Domaine B'] });
	const bytes = await fs.readFile(output);
	const vcf = bytes.toString('utf8');
	const unfolded = vcf.replace(/\r\n[ \t]/g, '');

	assert.equal(result.prospectCount, 1);
	assert.equal((vcf.match(/BEGIN:VCARD/g) || []).length, 1);
	assert.match(vcf, /CATEGORIES:Domaine A,Domaine B/);
	assert.match(unfolded, /TITLE:Directeur général du développement international Directeur général du développement international/);
	assert.match(unfolded, /TEL;VALUE=uri;TYPE=work;PREF=1:tel:\+33698765432/);
	assert.match(unfolded, /14\/09\/24 - Suivi récent/);
	assert.match(unfolded, /12\/09\/24 - Premier contact/);
	assert.ok(vcf.includes('\r\n '));
	assert.ok(bytes.includes(Buffer.from('\r\n')));
	assert.ok(!/(^|[^\r])\n/.test(vcf));
	for (const line of vcf.split('\r\n').filter(Boolean)) {
		assert.ok(Buffer.byteLength(line, 'utf8') <= 75, `${Buffer.byteLength(line, 'utf8')} bytes: ${line}`);
	}
});

test('EF06 refuse les domaines inconnus, une sélection vide et un fichier existant', async () => {
	const output = path.join(temp, 'errors.vcf');
	const exporter = new VcfExporter();
	const prospect = { name: 'Nom', firstName: '', company: 'Entreprise', domain: 'Domaine', remark: '' };
	await assert.rejects(() => exporter.export([prospect], output, { domains: ['Absent'] }), e => e.code === 'E09');
	await assert.rejects(() => exporter.export([], output, { domains: ['Domaine'] }), e => e.code === 'A06');

	await fs.writeFile(output, 'conserver');
	await assert.rejects(() => exporter.export([prospect], output, { domains: ['Domaine'] }), e => e.code === 'E12');
	assert.equal(await fs.readFile(output, 'utf8'), 'conserver');
	await exporter.export([prospect], output, { domains: ['Domaine'], force: true });
	assert.match(await fs.readFile(output, 'utf8'), /BEGIN:VCARD/);
});

test('EF06 est disponible dans la CLI avec un domaine répété', async () => {
	const base = path.join(temp, 'base');
	await fs.mkdir(base, { recursive: true });
	await fs.writeFile(path.join(base, 'prospect.bp'), [
		'### Domaine: Domaine A',
		'Nom: Dupont',
		'Prénom: Marie',
		'Entreprise: Exemple',
		'Fonction: Responsable',
		'Email: marie@example.fr',
		'Téléphone1: 0612345678',
		'Téléphone2:',
		'Remarque: 01/01/24 - Premier contact',
		'END',
		'### Domaine: Domaine B',
		'Nom: Dupont',
		'Prénom: Marie',
		'Entreprise: Exemple',
		'Fonction: Responsable',
		'Email: marie@example.fr',
		'Téléphone1: 0612345678',
		'Téléphone2:',
		'Remarque: 02/01/24 - Suivi',
		'END'
	].join('\r\n'), 'utf8');
	const output = path.join(temp, 'cli.vcf');
	const cli = path.join(root, 'src', 'caporalCli.js');
	const result = spawnSync(process.execPath, [
		cli, 'exporter-vcf', base, '--domaine', 'Domaine A', '--domaine', 'Domaine B', '--sortie', output
	], { cwd: root, encoding: 'utf8' });

	assert.equal(result.status, 1, `${result.stdout}\n${result.stderr}`);
	assert.match(result.stdout, /Prospects exportés : 1 \| Domaines : 2/);
	assert.equal(((await fs.readFile(output, 'utf8')).match(/BEGIN:VCARD/g) || []).length, 1);
});
