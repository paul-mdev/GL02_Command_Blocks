const fs = require('fs/promises');
const path = require('path');
const { randomBytes } = require('crypto');
const VcfParser = require('../parser/VcfParser');

function failure(code, message) {
	return Object.assign(new Error(message), { code });
}

function normalize(value) {
	return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
		.toLowerCase().replace(/\s+/g, ' ').trim();
}

function identity(prospect) {
	const email = normalize(prospect.email);
	return email || [prospect.name, prospect.firstName, prospect.company].map(normalize).join('|');
}

function datedRemark(value) {
	const match = value.match(/^(\d{2})\/(\d{2})\/(\d{2})\s*[:-]\s*(.+)$/);
	if (!match) return null;
	const [, day, month, shortYear] = match;
	const year = 2000 + Number(shortYear);
	const date = new Date(Date.UTC(year, Number(month) - 1, Number(day)));
	if (date.getUTCDate() !== Number(day) || date.getUTCMonth() !== Number(month) - 1) return null;
	return { date, value };
}

function history(remark) {
	return String(remark || '').split(/;\s*/).map((entry) => entry.trim()).filter(Boolean)
		.map((value, index) => ({ ...(datedRemark(value) || {}), value, index }));
}

function escapeText(value) {
	return String(value || '').replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n')
		.replace(/([,;])/g, '\\$1');
}

function fold(line) {
	let output = '';
	let bytes = 0;
	for (const character of line) {
		const size = Buffer.byteLength(character, 'utf8');
		if (bytes + size > 75) {
			output += '\r\n ';
			bytes = 1;
		}
		output += character;
		bytes += size;
	}
	return output;
}

function merge(prospects) {
	const groups = new Map();
	for (const prospect of prospects) {
		const key = identity(prospect);
		let group = groups.get(key);
		if (!group) {
			group = { prospect, prospectDate: 0, domains: new Set(), history: new Map() };
			groups.set(key, group);
		}
		group.domains.add(prospect.domain);
		const entries = history(prospect.remark);
		for (const item of entries) {
			const key = item.date ? `${item.date.toISOString()}|${item.value}` : item.value;
			if (!group.history.has(key)) group.history.set(key, item);
		}
		const mostRecent = entries.reduce((latest, item) =>
			item.date ? Math.max(latest, item.date.getTime()) : latest, 0);
		if (mostRecent > group.prospectDate) {
			group.prospect = prospect;
			group.prospectDate = mostRecent;
		}
	}
	return [...groups.values()];
}

function format(groups) {
	const cards = groups.map(({ prospect, domains, history: entries }) => {
		const fullName = [prospect.firstName, prospect.name].filter(Boolean).join(' ');
		const lines = [
			'BEGIN:VCARD',
			'VERSION:4.0',
			`FN:${escapeText(fullName)}`,
			`N:${escapeText(prospect.name)};${escapeText(prospect.firstName)};;;`,
			`ORG:${escapeText(prospect.company)}`
		];
		if (prospect.role) lines.push(`TITLE:${escapeText(prospect.role)}`);
		if (prospect.email) lines.push(`EMAIL;TYPE=work:${escapeText(prospect.email)}`);
		[prospect.phone1, prospect.phone2].forEach((phone, index) => {
			if (phone) lines.push(`TEL;VALUE=uri;TYPE=work;PREF=${index + 1}:tel:+33${phone.slice(1)}`);
		});
		const remarks = [...entries.values()].sort((a, b) =>
			(a.date?.getTime() || 0) - (b.date?.getTime() || 0) || a.index - b.index);
		if (remarks.length) lines.push(`NOTE:${escapeText(remarks.map(({ value }) => value).join('; '))}`);
		lines.push(`CATEGORIES:${[...domains].map(escapeText).join(',')}`, 'END:VCARD');
		return lines.map(fold).join('\r\n');
	});
	return `${cards.join('\r\n')}\r\n`;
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

class VcfExporter {
	async export(prospects, output, { domains = [], force = false } = {}) {
		if (path.extname(output).toLowerCase() !== '.vcf') {
			throw new Error('Le fichier de sortie doit avoir l’extension .vcf.');
		}
		const requested = Array.isArray(domains) ? domains : [domains];
		if (!requested.length) throw new Error('Au moins un domaine doit être indiqué avec --domaine.');
		if (!prospects.length) throw failure('A06', 'Aucun prospect à exporter.');
		const available = new Set(prospects.map(({ domain }) => domain).filter(Boolean));
		const unknown = requested.filter((domain) => !available.has(domain));
		if (unknown.length) throw failure('E09', `Domaine inconnu : ${unknown.join(', ')}.`);

		const selected = prospects.filter(({ domain }) => requested.includes(domain));
		if (!selected.length) throw failure('A06', 'Aucun prospect à exporter.');
		if (!force && await exists(output)) throw failure('E12', `Le fichier existe déjà : ${output}`);

		const directory = path.dirname(output);
		const temporary = path.join(directory, `.${path.basename(output)}.${process.pid}.${randomBytes(6).toString('hex')}.tmp.vcf`);
		try {
			const groups = merge(selected);
			await fs.writeFile(temporary, format(groups), { encoding: 'utf8', flag: 'wx' });
			const validation = await new VcfParser().load(temporary);
			if (validation.anomalies.length) {
				throw failure('E11', 'Le fichier généré contient des anomalies et ne peut pas être exporté.');
			}
			if (force) await fs.rename(temporary, output);
			else {
				await fs.link(temporary, output);
				await fs.unlink(temporary);
			}
			return { prospectCount: groups.length, domainCount: new Set(selected.map(({ domain }) => domain)).size };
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

module.exports = VcfExporter;
