const fs = require('fs/promises');
const path = require('path');
const { TextDecoder } = require('util');
const Prospect = require('./Prospect');

const REQUIRED = ['Nom', 'Prénom', 'Entreprise', 'Fonction', 'Email', 'Téléphone1', 'Remarque'];

async function collect(input) {
	const stats = await fs.stat(input);
	if (stats.isFile()) {
		if (path.extname(input).toLowerCase() !== '.bp') {
			throw Object.assign(new Error('Un fichier .bp ou un dossier est requis.'), { path: input });
		}
		return [input];
	}
	if (!stats.isDirectory()) {
		throw Object.assign(new Error('Un fichier .bp ou un dossier est requis.'), { path: input });
	}
	const entries = (await fs.readdir(input, { withFileTypes: true }))
		.sort((a, b) => a.name.localeCompare(b.name));
	const files = [];
	for (const entry of entries) {
		if (entry.isDirectory() && !entry.name.startsWith('_')) {
			files.push(...await collect(path.join(input, entry.name)));
		} else if (entry.isFile() && path.extname(entry.name).toLowerCase() === '.bp') {
			files.push(path.join(input, entry.name));
		}
	}
	return files;
}

function validDate(value) {
	const match = value.match(/^(\d{2})\/(\d{2})\/(\d{2})$/);
	if (!match) return false;
	const [day, month, year] = [Number(match[1]), Number(match[2]), 2000 + Number(match[3])];
	const date = new Date(Date.UTC(year, month - 1, day));
	return date.getUTCDate() === day && date.getUTCMonth() === month - 1 && date.getUTCFullYear() === year;
}

function validEmail(value) {
	const match = value.match(/^([A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+)@((?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,})$/);
	return !!match && !match[1].startsWith('.') && !match[1].endsWith('.') && !match[1].includes('..');
}

function today() {
	const date = new Date();
	return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${String(date.getFullYear()).slice(-2)}`;
}

class BpParser {
	static isValidEmail(value) {
		return validEmail(value);
	}

	constructor() {
		this.parsedProspects = [];
		this.anomalies = [];
		this.files = [];
		this.domains = new Set();
		this.domainFiles = new Map();
		this.recordCount = 0;
		this.rejectedCount = 0;
	}

	anomaly(code, message, file, line, severity = 'error') {
		this.anomalies.push({ code, message, file, line, severity });
	}

	async load(inputs, strict = false) {
		this.parsedProspects = [];
		this.anomalies = [];
		this.files = [];
		this.domains = new Set();
		this.domainFiles = new Map();
		this.recordCount = 0;
		this.rejectedCount = 0;

		for (const input of inputs) {
			try {
				this.files.push(...await collect(input));
			} catch (error) {
				this.anomaly('E01', `Chemin invalide ou illisible : ${error.message}`, error.path || input, 0);
			}
		}
		this.files = [...new Set(this.files)].sort();
		if (this.anomalies.some(({ code }) => code === 'E01')) return this.result(strict);

		for (const file of this.files) {
			let text;
			try {
				const bytes = await fs.readFile(file);
				text = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, '');
			} catch (error) {
				if (error instanceof TypeError) {
					this.anomaly('E02', 'Le fichier n’est pas un texte UTF-8 valide; il est ignoré.', file, 1);
				} else {
					this.anomaly('E01', `Fichier illisible : ${error.message}`, file, 0);
				}
				continue;
			}
			this.parseFile(file, text);
		}
		return this.result(strict);
	}

	parseFile(file, text) {
		const lines = text.split(/\r\n|\n|\r/);
		const firstAnomaly = this.anomalies.length;
		let domain = null;
		let hasDomain = false;
		let record = null;
		let ended = false;
		let skipping = false;

		const finish = (incomplete = false) => {
			if (!record) return;
			const current = record;
			record = null;
			this.recordCount++;
			if (incomplete) {
				this.anomaly('E07', 'Fin de fichier avant END; le dernier prospect est ignoré.', file, current.line);
				this.rejectedCount++;
			} else if (!domain) {
				this.anomaly('E03', 'Prospect ignoré sans en-tête de domaine valide.', file, current.line);
				this.rejectedCount++;
			} else {
				this.parseRecord(current, domain, file);
			}
		};

		for (const [index, raw] of lines.entries()) {
			const line = raw.trim();
			const number = index + 1;
			if (!line) continue;

			const header = line.match(/^###\s*Domaine\s*:\s*(.*)$/);
			if (header || /^###\s*Domaine\b/.test(line)) {
				finish();
				skipping = false;
				domain = header && header[1].trim() || null;
				if (domain) {
					hasDomain = true;
					this.domains.add(domain);
					const files = this.domainFiles.get(domain) || [];
					if (!files.includes(file)) files.push(file);
					this.domainFiles.set(domain, files);
				} else {
					this.anomaly('E03', 'En-tête de domaine manquant ou mal formé.', file, number);
				}
				ended = false;
				continue;
			}
			if (line === 'END') {
				finish();
				skipping = false;
				ended = true;
				continue;
			}
			if (ended) {
				this.anomaly('E04', 'Contenu après END.', file, number);
				ended = false;
			}

			const field = line.match(/^([^:]+)\s*:(.*)$/);
			const key = field && field[1].trim();
			if (key === 'Nom') {
				finish();
				skipping = false;
				record = { line: number, fields: [{ key, value: field[2].trim(), line: number }] };
			} else if (record) {
				record.fields.push({ key, value: field ? field[2].trim() : '', line: number });
			} else if (!skipping) {
				const code = domain ? 'E04' : 'E03';
				this.anomaly(code, 'Ligne de prospect mal formée ou sans domaine valide.', file, number);
				this.recordCount++;
				this.rejectedCount++;
				skipping = true;
			}
		}

		if (!hasDomain && !this.anomalies.slice(firstAnomaly).some(({ code }) => code === 'E03')) {
			this.anomaly('E03', 'En-tête de domaine manquant.', file, 1);
		}
		if (!ended) {
			if (record) finish(true);
			else this.anomaly('E07', 'Marqueur END manquant.', file, lines.length);
		}
	}

	parseRecord(record, domain, file) {
		const order = [...REQUIRED];
		order.splice(order.length - 1, 0, 'Téléphone2');
		const values = {};
		let index = 0;
		for (const item of record.fields) {
			if (order[index] === 'Téléphone2' && item.key !== 'Téléphone2') index++;
			if (item.key !== order[index]) {
				this.anomaly('E04', `Champ mal formé ou hors ordre : ${item.key || 'inconnu'}.`, file, item.line);
				this.rejectedCount++;
				return;
			}
			values[item.key] = item.value;
			index++;
		}
		const missing = REQUIRED.filter((key) => values[key] === undefined);
		if (missing.length) {
			this.anomaly('E04', `Champs manquants ou hors ordre : ${missing.join(', ')}.`, file, record.line);
			this.rejectedCount++;
			return;
		}
		if (!values.Nom || !values.Entreprise) {
			this.anomaly('E05', 'Nom et entreprise sont obligatoires.', file, record.line);
			this.rejectedCount++;
			return;
		}
		if (values.Email && !validEmail(values.Email)) {
			this.anomaly('A01', 'Adresse email invalide; elle est effacée.', file, record.line, 'warning');
			values.Email = '';
		}
		for (const key of ['Téléphone1', 'Téléphone2']) {
			if (values[key] && !/^0\d{9}$/.test(values[key])) {
				this.anomaly('A02', `${key} invalide; il est effacé.`, file, record.line, 'warning');
				values[key] = '';
			}
		}
		if (!values.Email && !values['Téléphone1']) {
			this.anomaly('E06', 'Aucun email ou téléphone 1 valide.', file, record.line);
			this.rejectedCount++;
			return;
		}

		if (values.Remarque && values.Remarque.split(';').some((entry) => {
			const match = entry.trim().match(/^(\d{2}\/\d{2}\/\d{2})\s*[:-]\s*.+$/);
			return !match || !validDate(match[1]);
		})) {
			this.anomaly('A03', 'Remarque ou date invalide; un préfixe daté est ajouté.', file, record.line, 'warning');
			values.Remarque = `${today()} - ${values.Remarque}`;
		}

		const prospect = new Prospect(values.Nom, values['Prénom'], values.Entreprise, values.Fonction,
			values.Email, values['Téléphone1'], values.Remarque, values['Téléphone2'] || '');
		prospect.domain = domain;
		prospect.source = { file, line: record.line };
		if (this.parsedProspects.some((item) =>
			['name', 'firstName', 'company', 'email', 'phone1'].every((key) => item[key] === prospect[key]))) {
			this.anomaly('A04', 'Prospect déjà présent; il est conservé sans fusion.', file, record.line, 'warning');
		}
		this.parsedProspects.push(prospect);
	}

	result(strict) {
		const commandFailure = this.anomalies.some(({ code }) => code === 'E01');
		const warnings = this.anomalies.filter(({ severity }) => severity === 'warning').length;
		const hasErrors = this.anomalies.length > warnings;
		const prospects = strict && this.anomalies.length ? [] : this.parsedProspects;
		if (strict && this.anomalies.length) this.parsedProspects = [];
		return {
			prospects, anomalies: this.anomalies, files: this.files, domainCount: this.domains.size,
			recordCount: this.recordCount, validCount: prospects.length, rejectedCount: this.rejectedCount,
			warningCount: warnings, exitCode: commandFailure ? 3 : hasErrors ? 2 : warnings ? 1 : 0
		};
	}
}

module.exports = BpParser;
