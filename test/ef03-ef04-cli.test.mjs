import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ici = path.dirname(fileURLToPath(import.meta.url));
const racine = path.resolve(ici, '..');
const cli = path.join(racine, 'src', 'caporalCli.js');
const base = path.join(racine, 'data_SujetB');

function lancer(args) {
	return spawnSync(process.execPath, [cli, ...args], { cwd: racine, encoding: 'utf8' });
}

test('EF03 expose doublons avec le filtre --domaine', () => {
	const help = lancer(['help', 'doublons']);
	assert.equal(help.status, 0);
	const helpText = help.stdout.replace(/\u001b\[[0-?]*[ -/]*[@-~]/g, '');
	assert.match(helpText, /USAGE — doublons/);
	assert.match(helpText, /--domaine/);

	const result = lancer(['doublons', base, '--domaine', 'Portiques de sécurité']);
	assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
	assert.match(result.stdout, /Portiques de sécurité/);
	assert.doesNotMatch(result.stdout, /Comptabilité et gestion/);
});

test('EF04 accepte --domaine en mode simulation', () => {
	const result = lancer([
		'resoudre', base, '--domaine', 'Portiques de sécurité', '--auto', '--simulation'
	]);
	assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
	assert.match(result.stdout, /SIMULATION/);
	assert.match(result.stdout, /Portiques de sécurité/);
	assert.doesNotMatch(result.stdout, /Comptabilité et gestion/);
});
