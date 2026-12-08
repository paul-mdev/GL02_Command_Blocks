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

const cli = require("@caporal/core").default;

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

	// duplicates
	.command('duplicates', 'Chercher les doublons dans un fichier')
	.argument('<target>', 'Le dossier contenant les fichiers .bp à analyser ou un fichier directement')
	.option('-s, --show', 'Afficher les détails des doublons trouvés', { validator : cli.BOOLEAN, default: false })
	.option('--domain <domain...>', 'Domaine à analyser (répétable)', { validator: cli.ARRAY, default: [] })
	.action(async ({args, options, logger}) => {
			let files = GetAllFiles(args);
			if(options.domain.length > 0){
				const results = await Promise.all(
					files.map(async (file) => ({
						file,
						domain: await GetDomain(file),
					}))
				);
				files = results
				.filter(({ domain }) => options.domain.includes(domain))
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
	.option('--domain <domain...>', 'Domaine à analyser (répétable)', { validator: cli.ARRAY, default: [] })
	.action(async ({args, options, logger}) => {
			let files = GetAllFiles(args);
			if(options.domain.length > 0){
				const results = await Promise.all(
					files.map(async (file) => ({
						file,
						domain: await GetDomain(file),
					}))
				);
				files = results
				.filter(({ domain }) => options.domain.includes(domain))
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