#!/usr/bin/env node
const fs = require('fs');
const colors = require('colors');
const BpParser = require('./parser/BpParser.js');
const VcfParser = require('./parser/VcfParser.js');
const BpExporter = require('./exporter/BpExporter.js');
const VcfExporter = require('./exporter/VcfExporter.js');
const {Duplicates, PreparateTable, ShowAllProspects, DeleteDuplicates, GetDomain, GetAllFiles} = require('./checkduplicates.js');
const vg = require('vega');
const vegalite = require('vega-lite');
const path = require('path');
const readline = require('node:readline/promises');

const cli = require("@caporal/core").default;

function describeImportProspect(prospect) {
	return `${prospect.name} ${prospect.firstName} | ${prospect.company} | ${prospect.email || '(sans email)'} | ${prospect.phone1 || '(sans téléphone)'}`;
}

async function choisirDoublonImport(group, suggested, logger) {
	const prompt = readline.createInterface({ input: process.stdin, output: process.stdout });
	try {
		group.forEach((prospect, index) => {
			logger.info(`${index + 1}. ${index === suggested ? '[proposé] ' : ''}${describeImportProspect(prospect)}`);
			if (prospect.remark) logger.info(`   Remarques : ${prospect.remark}`);
		});
		while (true) {
			const answer = (await prompt.question(`Quelle fiche conserver ? (Entrée = ${suggested + 1}) `)).trim();
			if (!answer) return suggested;
			const choice = Number(answer);
			if (Number.isInteger(choice) && choice >= 1 && choice <= group.length) return choice - 1;
			logger.warn(`Choisissez un numéro entre 1 et ${group.length}.`);
		}
	} finally {
		prompt.close();
	}
}

cli
	.name('SyncProspect')
	.bin('syncprospect')
	.version('0.07')
	.command('charger', 'Charger et valider une base de fichiers BP')
	.argument('<base...>', 'Fichiers .bp et/ou dossiers à charger')
	.option('--strict', 'Ne conserver aucun prospect en présence d’une anomalie', { validator: cli.BOOLEAN, default: false })
	.action(async ({args, options, logger}) => {
		const analyzer = new BpParser();
		const result = await analyzer.load(args.base, options.strict);
		result.anomalies.forEach((anomaly) => {
			const location = anomaly.line ? `${anomaly.file}:${anomaly.line}` : anomaly.file;
			logger.warn(`${location} [${anomaly.code}] ${anomaly.message}`);
		});
		logger.info(`Fichiers : ${result.files.length} | Domaines : ${result.domainCount} | Prospects lus : ${result.recordCount} | Valides : ${result.validCount} | Rejetés : ${result.rejectedCount} | Avertissements : ${result.warningCount}`);
		process.exitCode = result.exitCode;
	})
	.command('charger-vcf', 'Charger et valider un fichier VCF')
	.argument('<file>', 'Fichier .vcf à charger')
	.option('--strict', 'Ne conserver aucun prospect en présence d’une anomalie', { validator: cli.BOOLEAN, default: false })
	.action(async ({args, options, logger}) => {
		const analyzer = new VcfParser();
		const result = await analyzer.load(args.file, options.strict);
		result.anomalies.forEach((anomaly) => {
			const location = anomaly.line ? `${anomaly.file}:${anomaly.line}` : anomaly.file;
			logger.warn(`${location} [${anomaly.code}] ${anomaly.message}`);
		});
		logger.info(`Prospects lus : ${result.recordCount} | Valides : ${result.validCount} | Rejetés : ${result.rejectedCount}`);
		process.exitCode = result.exitCode;
	})
	.command('importer', 'Importer les contacts d’un carnet vCard dans une base')
	.argument('<file>', 'Fichier .vcf à importer')
	.option('--base <base>', 'Dossier ou fichier BP de la base cible', { required: true })
	.option('--commercial <name>', 'Nom du commercial ayant déposé le carnet', { required: true })
	.option('--domaine <domain>', 'Domaine par défaut si CATEGORIES ne correspond à aucun domaine')
	.option('--auto', 'Accepter automatiquement les fusions proposées', { validator: cli.BOOLEAN, default: false })
	.option('--simulation', 'Afficher le résultat sans modifier les fichiers', { validator: cli.BOOLEAN, default: false })
	.action(async ({args, options, logger}) => {
		try {
			const { importerVcf } = require('./importer/VcfImporter.js');
			const result = await importerVcf({
				file: args.file,
				base: options.base,
				commercial: options.commercial,
				defaultDomain: options.domaine,
				auto: options.auto,
				simulation: options.simulation,
				resolveDuplicate: (group, suggested) => choisirDoublonImport(group, suggested, logger)
			});
			logger.info(`vCard lues : ${result.read} | Candidats : ${result.candidates} | Ajouts : ${result.added} | Fusions : ${result.merged} | Rejets : ${result.rejected}`);
			if (result.simulation) logger.info('SIMULATION : aucun fichier n’a été modifié.');
			for (const anomaly of result.rejectedContacts) {
				logger.warn(`${anomaly.file}:${anomaly.line} [${anomaly.code}] ${anomaly.message}`);
			}
			for (const warning of result.warnings) {
				const location = warning.line ? `${warning.file || args.file}:${warning.line}` : (warning.file || args.file);
				logger.warn(`${location} [${warning.code}] ${warning.message}`);
			}
			for (const [code, count] of Object.entries(result.rejectReasons)) {
				logger.info(`${code} : ${count} contact(s) écarté(s).`);
			}
			if (!result.simulation) {
				const message = result.added || result.merged
					? 'Base mise à jour et journal d’import complété.'
					: 'Aucune modification de la base; journal d’import complété.';
				logger.info(message);
			}
			process.exitCode = result.rejected || result.warnings.length ? 1 : 0;
		} catch (error) {
			logger.error(`${error.code ? `[${error.code}] ` : ''}${error.message}`);
			process.exitCode = error.exitCode ?? (['E10', 'E11'].includes(error.code) ? 2 : 3);
		}
	})
	.command('exporter-bp', 'Exporter une base de prospects au format BP')
	.argument('<base...>', 'Fichiers .bp et/ou dossiers à exporter')
	.option('--sortie <file>', 'Fichier .bp de sortie', { required: true })
	.option('--domaine <domain...>', 'Domaine à exporter (répétable)', { validator: cli.ARRAY, default: [] })
	.option('--forcer', 'Remplacer le fichier de sortie s’il existe', { validator: cli.BOOLEAN, default: false })
	.action(async ({args, options, logger}) => {
		const analyzer = new BpParser();
		const result = await analyzer.load(args.base);
		result.anomalies.forEach((anomaly) => {
			const location = anomaly.line ? `${anomaly.file}:${anomaly.line}` : anomaly.file;
			logger.warn(`${location} [${anomaly.code}] ${anomaly.message}`);
		});
		try {
			const exported = await new BpExporter().export(result.prospects, options.sortie, {
				domains: options.domaine || [], force: options.forcer
			});
			logger.info(`Prospects exportés : ${exported.prospectCount} | Domaines : ${exported.domainCount}`);
			process.exitCode = result.exitCode;
		} catch (error) {
			logger.error(`${error.code ? `[${error.code}] ` : ''}${error.message}`);
			process.exitCode = error.code === 'A06' ? 1 : 2;
		}
	})
	.command('exporter-vcf', 'Exporter des prospects au format vCard')
	.argument('<base...>', 'Fichiers .bp et/ou dossiers à exporter')
	.option('--domaine <domain...>', 'Domaine à exporter (répétable)', { validator: cli.ARRAY, default: [] })
	.option('--sortie <file>', 'Fichier .vcf de sortie', { required: true })
	.option('--forcer', 'Remplacer le fichier de sortie s’il existe', { validator: cli.BOOLEAN, default: false })
	.action(async ({args, options, logger}) => {
		const analyzer = new BpParser();
		const result = await analyzer.load(args.base);
		result.anomalies.forEach((anomaly) => {
			const location = anomaly.line ? `${anomaly.file}:${anomaly.line}` : anomaly.file;
			logger.warn(`${location} [${anomaly.code}] ${anomaly.message}`);
		});
		try {
			const exported = await new VcfExporter().export(result.prospects, options.sortie, {
				domains: options.domaine || [], force: options.forcer
			});
			logger.info(`Prospects exportés : ${exported.prospectCount} | Domaines : ${exported.domainCount}`);
			process.exitCode = result.exitCode;
		} catch (error) {
			logger.error(`${error.code ? `[${error.code}] ` : ''}${error.message}`);
			process.exitCode = error.code === 'A06' ? 1 : 2;
		}
	})

	// fichier formatJournal.mjs
	.command('journal-imports', 'Afficher le bilan des imports par commercial')
	.action(async ({ logger }) => {
    const { totauxCommercial } = await import('./parser/formatJournal.mjs');
    const { reponse, erreurs } = await totauxCommercial();

    if (erreurs.includes('E01')) {
        logger.error('E01 — Fichier BASE/journal_imports.txt introuvable.');
        process.exitCode = 1;
        return;
    }

    for (const erreur of erreurs) {
        logger.warn(erreur);
    }

    if (reponse.length === 0) {
        logger.info('Aucun import valide dans le journal.');
        return;
    }

    console.table(reponse);
	})

	// readme
	.command('readme', 'Display the README.md file')
	.action(({args, options, logger}) => {
		console.log("Displaying README.md file");
		fs.readFile("./README.md", 'utf8', function(err, data){
			if(err){
				return logger.warn(err);
			}
			
			logger.info(data);
		});
		
	})

	// doublons
	.command('doublons', 'Chercher les doublons dans un fichier')
	.argument('<target>', 'Le dossier contenant les fichiers .bp à analyser ou un fichier directement')
	.option('-s, --show', 'Afficher les détails des doublons trouvés', { validator : cli.BOOLEAN, default: false })
	.option('--domaine <domain...>', 'Domaine à analyser (répétable)', { validator: cli.ARRAY, default: [] })
	.action(async ({args, options, logger}) => {
			let files = GetAllFiles(args);
			if(options.domaine.length > 0){
				const results = await Promise.all(
					files.map(async (file) => ({
						file,
						domain: await GetDomain(file),
					}))
				);
				files = results
				.filter(({ domain }) => options.domaine.includes(domain))
				.map(({ file }) => file);
				if (files.length === 0) {
					logger.info("Aucun fichier correspondant aux domaines spécifiés n'a été trouvé.".yellow);
					return;
				}
			}
			for(let file of files){
				const records = await PreparateTable(file);
				let duplicates = Duplicates(records);
				logger.info('-------------' + await GetDomain(file) + '-------------');

				if(duplicates.SamePerson.length === 0 && duplicates.SameCompany.length === 0){
					logger.info("Pas de doublons trouvés".green);
				}else{
					logger.info("Doublons trouvés à ces positions: ");
					let categories = Object.entries(duplicates);   // [["samePerson", [[1, 3], [2, 4]]], ["sameCompany", [[...]]]]
					let a_jour = categories.pop();   // ["AJour", {person: [1, 4], company: [2]}]
					a_jour = a_jour[1];  // {person: [1, 4], company: [2]}
					
					ShowAllProspects(categories, a_jour, records, options, logger);
				}
				logger.info("");
		};	
	})

	.command('resoudre', 'Résoudre les doublons dans un fichier')
	.argument('<target>', 'Le dossier contenant les fichiers .bp à analyser ou un fichier directement')
	.option('--auto', 'Supprimer automatiquement les doublons trouvés', { validator : cli.BOOLEAN, default: false })
	.option('--simulation', 'Ne pas supprimer les doublons trouvés, mais afficher ce qui serait supprimé', { validator : cli.BOOLEAN, default: false })
	.option('--domaine <domain...>', 'Domaine à analyser (répétable)', { validator: cli.ARRAY, default: [] })
	.action(async ({args, options, logger}) => {
			let files = GetAllFiles(args);
			if(options.domaine.length > 0){
				const results = await Promise.all(
					files.map(async (file) => ({
						file,
						domain: await GetDomain(file),
					}))
				);
				files = results
				.filter(({ domain }) => options.domaine.includes(domain))
				.map(({ file }) => file);
				if (files.length === 0) {
					logger.info("Aucun fichier correspondant aux domaines spécifiés n'a été trouvé.".yellow);
					return;
				}
			}
			for(let file of files){
				const records = await PreparateTable(file);
				let duplicates = Duplicates(records);
				logger.info('-------------' + await GetDomain(file) + '-------------');
				await DeleteDuplicates(records, duplicates, options, logger, file);
				logger.info("");
			}	
		});

const EF_COMMANDS = new Set(['coordination', 'vue-secteurs', 'chronologie']);
if (EF_COMMANDS.has(process.argv[2])) {
	import('./index.mjs').catch((error) => {
		console.error(error.message);
		process.exitCode = error.code || 3;
	});
} else {
	cli.run(process.argv.slice(2));
}