const fs = require('fs/promises');
const path = require('path');
const { randomBytes } = require('crypto');
const BpParser = require('../parser/BpParser');

const FIELDS = [
	['Nom', 'name'],
	['Prénom', 'firstName'],
	['Entreprise', 'company'],
	['Fonction', 'role'],
	['Email', 'email'],
	['Téléphone1', 'phone1'],
	['Téléphone2', 'phone2']
];

function failure(code, message) {
	return Object.assign(new Error(message), { code });
}

function isValidDate(value) {
	const match = value.match(/^(\d{2})\/(\d{2})\/(\d{2})$/);
	if (!match) return false;
	const [day, month, year] = [Number(match[1]), Number(match[2]), 2000 + Number(match[3])];
	const date = new Date(Date.UTC(year, month - 1, day));
	return date.getUTCDate() === day && date.getUTCMonth() === month - 1
		&& date.getUTCFullYear() === year;
}

function today() {
	const date = new Date();
	return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${String(date.getFullYear()).slice(-2)}`;
}

function remarks(value) {
	return String(value || '').split(';').map((entry, index) => {
		const text = entry.trim();
		if (!text) return null;
		const match = text.match(/^(\d{2}\/\d{2}\/\d{2})\s*[:-]\s*(.+)$/);
		const date = match && isValidDate(match[1]) ? match[1] : today();
		const note = match && isValidDate(match[1]) ? match[2].trim() : text;
		const [, day, month, year] = date.match(/^(\d{2})\/(\d{2})\/(\d{2})$/);
		return { date, note, order: (2000 + Number(year)) * 10000 + Number(month) * 100 + Number(day), index };
	}).filter(Boolean).sort((a, b) => a.order - b.order || a.index - b.index)
		.map(({ date, note }) => `${date} - ${note}`).join('; ');
}

function compareText(left, right) {
	return String(left || '').toLocaleLowerCase('fr').localeCompare(String(right || '').toLocaleLowerCase('fr'), 'fr');
}

function format(prospects, emptyDomains = []) {
	const groups = new Map();
	for (const domain of emptyDomains) groups.set(domain, []);
	for (const prospect of prospects) {
		if (!prospect.domain) throw failure('E11', 'Un prospect ne possède pas de domaine.');
		const group = groups.get(prospect.domain) || [];
		group.push(prospect);
		groups.set(prospect.domain, group);
	}

	const lines = [];
	for (const [domain, group] of [...groups].sort(([a], [b]) => compareText(a, b))) {
		lines.push(`### Domaine: ${domain}`);
		group.sort((a, b) => compareText(a.name, b.name)
			|| compareText(a.firstName, b.firstName) || compareText(a.company, b.company));
		for (const prospect of group) {
			const note = remarks(prospect.remark);
			for (const [label, property] of FIELDS) {
				const value = prospect[property] || '';
				lines.push(`${label}:${value ? ` ${value}` : ''}`);
				if (label === 'Téléphone2') lines.push(`Remarque:${note ? ` ${note}` : ''}`);
			}
		}
		lines.push('END');
	}
	return lines.join('\r\n');
}

async function exists(file) {
	try {
		await fs.lstat(file);
		return true;
	} catch (error) {
		if (error.code === 'ENOENT') return false;
		throw error;
	}
}

class BpExporter {
	async export(prospects, output, { domains = [], force = false, emptyDomains = [], allowWarnings = false } = {}) {
		if (path.extname(output).toLowerCase() !== '.bp') {
			throw new Error('Le fichier de sortie doit avoir l’extension .bp.');
		}
		const requested = Array.isArray(domains) ? domains : [domains];
		const available = new Set(prospects.map(({ domain }) => domain).filter(Boolean));
		const unknown = requested.filter((domain) => !available.has(domain));
		if (unknown.length) throw failure('E09', `Domaine inconnu : ${unknown.join(', ')}.`);

		const selected = prospects.filter(({ domain }) => !requested.length || requested.includes(domain));
		if (!selected.length && !emptyDomains.length) throw failure('A06', 'Aucun prospect à exporter.');
		if (!force && await exists(output)) throw failure('E12', `Le fichier existe déjà : ${output}`);

		const directory = path.dirname(output);
		const temporary = path.join(directory, `.${path.basename(output)}.${process.pid}.${randomBytes(6).toString('hex')}.tmp.bp`);
		try {
			await fs.writeFile(temporary, format(selected, emptyDomains), { encoding: 'utf8', flag: 'wx' });
			const validation = await new BpParser().load([temporary]);
			if (validation.anomalies.some(anomaly => !allowWarnings || anomaly.severity !== 'warning')) {
				throw failure('E11', 'Le fichier généré contient des anomalies et ne peut pas être exporté.');
			}
			if (force) await fs.rename(temporary, output);
			else {
				await fs.link(temporary, output);
				await fs.unlink(temporary);
			}
			return { prospectCount: selected.length, domainCount: new Set(selected.map(({ domain }) => domain)).size };
		} catch (error) {
			try {
				await fs.unlink(temporary);
			} catch (cleanupError) {
				if (cleanupError.code !== 'ENOENT') {
					error.message += ` Échec du nettoyage du fichier temporaire : ${cleanupError.message}`;
				}
			}
			if (error.code === 'EEXIST' && !force) {
				throw failure('E12', `Le fichier existe déjà : ${output}`);
			}
			throw error;
		}
	}
}

module.exports = BpExporter;
