#!/usr/bin/env node
const fs = require('fs');
const BpParser = require('./parser/BpParser.js');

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


cli.run(process.argv.slice(2));
	