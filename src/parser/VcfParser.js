const fs = require('fs/promises');
const path = require('path');
const { TextDecoder } = require('util');
const Prospect = require('./Prospect');

function decode(value) {
	return value.replace(/\\([\\,;nN])/g, (_, escaped) => {
		if (escaped === 'n' || escaped === 'N') return '\n';
		return escaped;
	});
}

function components(value) {
	const result = [];
	let current = '';
	let escaped = false;
	for (const character of value) {
		if (escaped) {
			current += character;
			escaped = false;
		} else if (character === '\\') {
			current += character;
			escaped = true;
		} else if (character === ';') {
			result.push(current);
			current = '';
		} else current += character;
	}
	result.push(current);
	return result;
}

function splitList(value, separator) {
	const result = [];
	let current = '';
	let escaped = false;
	for (const character of value) {
		if (escaped) {
			current += `\\${character}`;
			escaped = false;
		} else if (character === '\\') {
			escaped = true;
		} else if (character === separator) {
			result.push(current);
			current = '';
		} else current += character;
	}
	if (escaped) current += '\\';
	result.push(current);
	return result;
}

function property(line) {
	const separator = line.indexOf(':');
	if (separator < 0) return null;
	const [rawName] = line.slice(0, separator).split(';');
	return {
		name: rawName.slice(rawName.lastIndexOf('.') + 1).toUpperCase(),
		value: line.slice(separator + 1)
	};
}

function parseCard(lines, file, line, anomalies) {
	const values = new Map();
	let malformed = false;
	for (const content of lines) {
		const item = property(content);
		if (!item) {
			anomalies.push({ code: 'E08', message: 'Propriété vCard mal formée.', file, line });
			malformed = true;
			continue;
		}
		const list = values.get(item.name) || [];
		list.push(item.value);
		values.set(item.name, list);
	}

	if (malformed) return null;
	const version = (values.get('VERSION') || [])[0];
	if (!['3.0', '4.0'].includes(version) || !(values.get('FN') || []).length) {
		anomalies.push({
			code: 'E08', message: 'Carte vCard invalide : VERSION 3.0/4.0 et FN sont requis.', file, line
		});
		return null;
	}

	const structuredName = components((values.get('N') || [])[0] || '');
	const phones = (values.get('TEL') || []).map(decode);
	const emails = (values.get('EMAIL') || []).map(decode);
	const organization = components((values.get('ORG') || [])[0] || '')[0];
	const note = (values.get('NOTE') || []).map(decode).join('; ');
	const noteEntries = note.split(/;\s*/).map(entry => entry.trim()).filter(Boolean);
	const categories = (values.get('CATEGORIES') || [])
		.flatMap(value => splitList(value, ','))
		.map(decode)
		.map(value => value.trim())
		.filter(Boolean);
	const prospect = new Prospect(
		decode(structuredName[0] || (values.get('FN') || [''])[0]),
		decode(structuredName[1] || ''),
		decode(organization),
		decode((values.get('TITLE') || [''])[0]),
		emails[0] || '',
		phones[0] || '',
		note,
		phones[1] || ''
	);
	prospect.categories = categories;
	prospect.noteEntries = noteEntries;
	prospect.source = { file, line };
	return prospect;
}

class VcfParser {
	constructor() {
		this.parsedProspects = [];
		this.anomalies = [];
		this.recordCount = 0;
		this.rejectedCount = 0;
	}

	async load(input, strict = false) {
		this.parsedProspects = [];
		this.anomalies = [];
		this.recordCount = 0;
		this.rejectedCount = 0;
		let text;
		try {
			if (path.extname(input).toLowerCase() !== '.vcf') {
				throw new Error('Un fichier .vcf est requis.');
			}
			text = new TextDecoder('utf-8', { fatal: true })
				.decode(await fs.readFile(input)).replace(/^\uFEFF/, '');
		} catch (error) {
			const code = error instanceof TypeError ? 'E02' : 'E01';
			this.anomalies.push({ code, message: error.message, file: input, line: 0 });
			return this.result(strict);
		}

		this.parseFile(input, text);
		return this.result(strict);
	}

	parseFile(file, text) {
		const lines = [];
		for (const raw of text.split(/\r\n|\n|\r/)) {
			if (/^[ \t]/.test(raw) && lines.length) lines[lines.length - 1] += raw.slice(1);
			else lines.push(raw);
		}

		let card = null;
		let cardLine = 0;
		for (const [index, raw] of lines.entries()) {
			const line = raw;
			if (!line.trim()) continue;
			if (line.toUpperCase() === 'BEGIN:VCARD') {
				if (card) {
					this.recordCount++;
					this.anomaly(file, cardLine);
				}
				card = [];
				cardLine = index + 1;
			} else if (line.toUpperCase() === 'END:VCARD') {
				if (!card) this.anomaly(file, index + 1);
				else {
					this.recordCount++;
					const prospect = parseCard(card, file, cardLine, this.anomalies);
					if (prospect) this.parsedProspects.push(prospect);
					else this.rejectedCount++;
					card = null;
				}
			} else if (card) card.push(line);
			else this.anomaly(file, index + 1);
		}
		if (card) {
			this.recordCount++;
			this.rejectedCount++;
			this.anomalies.push({
				code: 'E03', message: 'Carte vCard incomplète : END:VCARD manquant.', file, line: cardLine
			});
		}
	}

	anomaly(file, line) {
		this.rejectedCount++;
		this.anomalies.push({ code: 'E08', message: 'Structure vCard mal formée.', file, line });
	}

	result(strict) {
		const prospects = strict && this.anomalies.length ? [] : this.parsedProspects;
		return {
			prospects, anomalies: this.anomalies, recordCount: this.recordCount,
			validCount: prospects.length, rejectedCount: this.rejectedCount,
			exitCode: this.anomalies.length ? 2 : 0
		};
	}
}

module.exports = VcfParser;
