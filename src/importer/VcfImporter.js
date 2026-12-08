const fs = require('node:fs/promises');
const fsNative = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const BpParser = require('../parser/BpParser');
const BpExporter = require('../exporter/BpExporter');
const VcfParser = require('../parser/VcfParser');

function failure(code, message, exitCode = 2) {
	return Object.assign(new Error(message), { code, exitCode });
}

function normalize(value) {
	return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
		.toLowerCase().replace(/\s+/g, ' ').trim();
}

function dateStamp(date = new Date()) {
	return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${String(date.getFullYear()).slice(-2)}`;
}

function parseBpDate(value) {
	const match = String(value).match(/^(\d{2})\/(\d{2})\/(\d{2}|\d{4})$/);
	if (!match) return null;
	const year = match[3].length === 2 ? 2000 + Number(match[3]) : Number(match[3]);
	const date = new Date(Date.UTC(year, Number(match[2]) - 1, Number(match[1])));
	if (date.getUTCFullYear() !== year || date.getUTCMonth() !== Number(match[2]) - 1
		|| date.getUTCDate() !== Number(match[1])) return null;
	return { date, year: String(year).slice(-2), day: match[1], month: match[2] };
}

function remarkDate(value) {
	const match = String(value).trim().match(/^(\d{2}\/\d{2}\/(?:\d{2}|\d{4}))\s*[:-]\s*(.*)$/);
	const parsed = match && parseBpDate(match[1]);
	return parsed ? { time: parsed.date.getTime(), text: `${parsed.day}/${parsed.month}/${parsed.year} - ${match[2].trim()}` } : null;
}

function normalizeRemarks(prospect, importedAt) {
	return (prospect.noteEntries || String(prospect.remark || '').split(/;\s*/))
		.map(entry => String(entry).trim())
		.filter(Boolean)
		.map(entry => {
			const dated = remarkDate(entry);
			return dated ? dated.text : `${importedAt} - ${entry}`;
		})
		.join('; ');
}

function frenchPhone(value) {
	let phone = String(value || '').trim().replace(/^tel:/i, '');
	phone = phone.replace(/[\s().-]/g, '');
	if (phone.startsWith('+33')) phone = `0${phone.slice(3)}`;
	else if (phone.startsWith('0033')) phone = `0${phone.slice(4)}`;
	return phone.replace(/\D/g, '');
}

function identity(prospect) {
	const email = normalize(prospect.email);
	return email || `${normalize(prospect.name)}|${normalize(prospect.firstName)}|${normalize(prospect.company)}`;
}

function domainKey(prospect) {
	return `${normalize(prospect.domain)}|${identity(prospect)}`;
}

function latestContact(prospect) {
	let latest = Number.NEGATIVE_INFINITY;
	for (const entry of String(prospect.remark || '').split(/;\s*/)) {
		const dated = remarkDate(entry);
		if (dated && dated.time > latest) latest = dated.time;
	}
	return latest;
}

function suggestedIndex(group) {
	let selected = 0;
	let latest = latestContact(group[0]);
	for (let index = 1; index < group.length; index++) {
		const date = latestContact(group[index]);
		if (date > latest) {
			selected = index;
			latest = date;
		}
	}
	return selected;
}

function mergeRemarks(group) {
	const entries = new Map();
	let index = 0;
	for (const prospect of group) {
		for (const entry of String(prospect.remark || '').split(/;\s*/)) {
			const text = entry.trim();
			if (text && !entries.has(text)) entries.set(text, { text, date: latestContact({ remark: text }), index });
			index++;
		}
	}
	return [...entries.values()]
		.sort((a, b) => a.date - b.date || a.index - b.index)
		.map(entry => entry.text)
		.join('; ');
}

function resolveDomains(prospect, domainByName, defaultDomain) {
	const matched = [];
	for (const category of prospect.categories || []) {
		const domain = domainByName.get(normalize(category));
		if (domain && !matched.includes(domain)) matched.push(domain);
	}
	if (matched.length) return matched;
	const fallback = defaultDomain && domainByName.get(normalize(defaultDomain));
	return fallback ? [fallback] : [];
}

function timestamp() {
	const date = new Date();
	return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}T${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}:${String(date.getSeconds()).padStart(2, '0')}`;
}

function journalEntry({ commercial, file, candidates, added, merged, rejected }) {
	const fields = [commercial, file];
	if (fields.some(value => /[;\r\n]/.test(value))) {
		throw failure('E03', 'Le nom du commercial ou du fichier ne peut pas contenir de point-virgule ni de retour à la ligne.', 3);
	}
	return `${timestamp()};${commercial};${file};${candidates};${added};${merged};${rejected}\r\n`;
}

async function restoreFiles(backups, replaced) {
	const errors = [];
	for (const file of [...replaced].reverse()) {
		try {
			await fs.copyFile(backups.get(file), file);
		} catch (error) {
			errors.push(`${file}: ${error.message}`);
		}
	}
	return errors;
}

async function commitImport({ plans, changedFiles, domainFiles, journalPath, entry }) {
	const staged = new Map();
	const backups = new Map();
	const replaced = [];
	let journalOriginal = null;
	let journalTouched = false;
	let commitStarted = false;
	try {
		for (const file of [...changedFiles].sort()) {
			const temporary = path.join(path.dirname(file),
				`.${path.basename(file)}.${process.pid}.${randomBytes(6).toString('hex')}.stage.bp`);
			const emptyDomains = [...domainFiles]
				.filter(([domain, files]) => files.includes(file)
					&& !(plans.get(file) || []).some(prospect => normalize(prospect.domain) === normalize(domain)))
				.map(([domain]) => domain);
			await new BpExporter().export(plans.get(file) || [], temporary, { emptyDomains, allowWarnings: true });
			staged.set(file, temporary);
		}

		commitStarted = true;
		for (const file of [...changedFiles].sort()) {
			const backup = `${file}.${Date.now()}.${randomBytes(4).toString('hex')}.bak`;
			await fs.copyFile(file, backup, fsNative.constants.COPYFILE_EXCL);
			backups.set(file, backup);
		}

		for (const file of [...changedFiles].sort()) {
			await fs.rename(staged.get(file), file);
			replaced.push(file);
		}

		try {
			journalOriginal = await fs.readFile(journalPath);
		} catch (error) {
			if (error.code !== 'ENOENT') throw error;
		}
		const needsSeparator = journalOriginal && journalOriginal.length
			&& journalOriginal[journalOriginal.length - 1] !== 10;
		journalTouched = true;
		await fs.appendFile(journalPath, `${needsSeparator ? '\r\n' : ''}${entry}`, 'utf8');
	} catch (error) {
		const rollbackErrors = await restoreFiles(backups, replaced);
		if (journalTouched) {
			try {
				if (journalOriginal === null) await fs.unlink(journalPath);
				else await fs.writeFile(journalPath, journalOriginal);
			} catch (rollbackError) {
				if (rollbackError.code !== 'ENOENT') rollbackErrors.push(`${journalPath}: ${rollbackError.message}`);
			}
		}
		for (const temporary of staged.values()) {
			try { await fs.unlink(temporary); } catch (cleanupError) {
				if (cleanupError.code !== 'ENOENT') rollbackErrors.push(`${temporary}: ${cleanupError.message}`);
			}
		}
		if (!commitStarted) {
			if (error.code === 'E11') throw error;
			throw failure('E10', `Échec de préparation de l’import : ${error.message}. Aucun fichier de la base n’a été modifié.`, 2);
		}
		const detail = rollbackErrors.length ? ` Échec de la restauration : ${rollbackErrors.join('; ')}` : '';
		const status = rollbackErrors.length
			? `La restauration n’a pas pu être confirmée.${detail}`
			: 'La base a été restaurée.';
		throw failure('E10', `Échec de l’écriture de l’import : ${error.message}. ${status}`, 2);
	}
}

async function importerVcf({
	file, base, commercial, defaultDomain = '', auto = false, simulation = false, resolveDuplicate
}) {
	if (!String(commercial || '').trim()) throw failure('E03', 'Le nom du commercial est obligatoire.', 3);
	const commercialName = String(commercial).trim();
	const sourceFile = path.resolve(file);
	const basePath = path.resolve(base);
	let baseStats;
	try {
		baseStats = await fs.stat(basePath);
	} catch (error) {
		throw failure('E01', `Base introuvable ou illisible : ${error.message}`, 3);
	}

	const analyzer = new BpParser();
	const baseResult = await analyzer.load([basePath]);
	const blockingBaseIssue = baseResult.anomalies.find(anomaly =>
		anomaly.severity !== 'warning');
	if (blockingBaseIssue) {
		throw failure(blockingBaseIssue.code, `La base contient une erreur et ne peut pas être modifiée : ${blockingBaseIssue.message}`, 3);
	}

	const vcfResult = await new VcfParser().load(sourceFile);
	const inputIssue = vcfResult.anomalies.find(anomaly => anomaly.code === 'E01' || anomaly.code === 'E02');
	if (inputIssue) throw failure(inputIssue.code, inputIssue.message, 3);

	const baseDirectory = baseStats.isDirectory() ? basePath : path.dirname(basePath);
	const domainByName = new Map();
	for (const domain of analyzer.domains) {
		if (!domainByName.has(normalize(domain))) domainByName.set(normalize(domain), domain);
	}

	const records = [...baseResult.prospects];
	const plans = new Map(analyzer.files.map(source => [
		source,
		baseResult.prospects.filter(prospect => prospect.source?.file === source)
	]));
	const domainFiles = analyzer.domainFiles;
	const changedFiles = new Set();
	const rejectReasons = new Map();
	const rejected = [];
	const warnings = baseResult.anomalies
		.filter(anomaly => anomaly.severity === 'warning')
		.map(anomaly => ({ ...anomaly }));
	let candidates = vcfResult.rejectedCount;
	let added = 0;
	let merged = 0;
	if (vcfResult.rejectedCount) rejectReasons.set('E08', vcfResult.rejectedCount);
	for (const anomaly of vcfResult.anomalies) {
		if (anomaly.code === 'E08') rejected.push(anomaly);
	}

	const reject = (code, message, prospect) => {
		rejectReasons.set(code, (rejectReasons.get(code) || 0) + 1);
		rejected.push({ code, message, file: sourceFile, line: prospect?.source?.line || 0 });
	};

	const importedAt = dateStamp();
	for (const vcard of vcfResult.prospects) {
		const domains = resolveDomains(vcard, domainByName, defaultDomain);
		if (!domains.length) {
			candidates++;
			reject('E09', 'Aucun domaine connu dans CATEGORIES et aucun domaine par défaut valide.', vcard);
			continue;
		}

		for (const domain of domains) {
			candidates++;
			const prospect = {
				name: String(vcard.name || '').trim(),
				firstName: String(vcard.firstName || '').trim(),
				company: String(vcard.company || '').trim(),
				role: String(vcard.role || '').trim(),
				email: String(vcard.email || '').trim(),
				phone1: frenchPhone(vcard.phone1),
				phone2: frenchPhone(vcard.phone2),
				remark: normalizeRemarks(vcard, importedAt),
				domain,
				source: { file: sourceFile, line: vcard.source?.line || 0 }
			};

			if (!prospect.name || !prospect.company) {
				reject('E05', 'Nom ou entreprise manquant; prospect écarté.', vcard);
				continue;
			}
			if (prospect.email && !BpParser.isValidEmail(prospect.email)) {
				warnings.push({ code: 'A01', message: `Email invalide pour ${prospect.name}; valeur écartée.`, file: sourceFile, line: vcard.source?.line || 0 });
				prospect.email = '';
			}
			for (const field of ['phone1', 'phone2']) {
				if (prospect[field] && !/^0\d{9}$/.test(prospect[field])) {
					warnings.push({ code: 'A02', message: `Téléphone invalide pour ${prospect.name}; valeur écartée.`, file: sourceFile, line: vcard.source?.line || 0 });
					prospect[field] = '';
				}
			}
			if (!prospect.email && !prospect.phone1 && prospect.phone2) {
				prospect.phone1 = prospect.phone2;
				prospect.phone2 = '';
			}
			if (!prospect.email && !prospect.phone1) {
				reject('E06', 'Aucun email ou téléphone valide; prospect écarté.', vcard);
				continue;
			}

			const matches = records.filter(existing => domainKey(existing) === domainKey(prospect));
			if (!matches.length) {
				const target = domainFiles.get(domain)?.[0];
				if (!target) {
					reject('E09', `Aucun fichier BP ne porte le domaine « ${domain} ».`, vcard);
					continue;
				}
				prospect.source = { file: target, line: 0 };
				records.push(prospect);
				plans.get(target).push(prospect);
				changedFiles.add(target);
				added++;
				continue;
			}

			const group = [...matches, prospect];
			const suggested = suggestedIndex(group);
			let selected = suggested;
			if (!auto) {
				if (typeof resolveDuplicate !== 'function') {
					throw failure('E03', 'La résolution interactive des doublons est indisponible; utilisez --auto.', 3);
				}
				selected = await resolveDuplicate(group, suggested);
				if (!Number.isInteger(selected) || selected < 0 || selected >= group.length) {
					throw failure('E03', 'Choix de résolution invalide; aucun fichier n’a été modifié.', 3);
				}
			}
			const chosen = group[selected];
			const target = chosen.source?.file && plans.has(chosen.source.file)
				? chosen.source.file : domainFiles.get(domain)?.[0];
			if (!target) {
				reject('E09', `Aucun fichier BP ne porte le domaine « ${domain} ».`, vcard);
				continue;
			}

			for (const match of matches) {
				const source = match.source?.file;
				if (source && plans.has(source)) {
					plans.set(source, plans.get(source).filter(record => record !== match));
					changedFiles.add(source);
				}
				records.splice(records.indexOf(match), 1);
			}
			const mergedProspect = {
				...chosen,
				domain,
				remark: mergeRemarks(group),
				source: { file: target, line: chosen.source?.line || 0 }
			};
			records.push(mergedProspect);
			plans.get(target).push(mergedProspect);
			changedFiles.add(target);
			merged++;
		}
	}

	const rejectedCount = [...rejectReasons.values()].reduce((total, count) => total + count, 0);
	const entry = journalEntry({
		commercial: commercialName,
		file: path.basename(sourceFile),
		candidates,
		added,
		merged,
		rejected: rejectedCount
	});

	if (!simulation) {
		const journalPath = path.join(baseDirectory, 'journal_imports.txt');
		await commitImport({ plans, changedFiles, domainFiles, journalPath, entry });
	}

	return {
		read: vcfResult.recordCount,
		candidates,
		added,
		merged,
		rejected: rejectedCount,
		rejectReasons: Object.fromEntries(rejectReasons),
		rejectedContacts: [...vcfResult.anomalies.filter(anomaly => anomaly.code === 'E08'), ...rejected],
		warnings,
		simulation
	};
}

module.exports = { importerVcf };
