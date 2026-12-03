#!/usr/bin/env node
const fs = require('fs');
const colors = require('colors');
const BpParser = require('./parser/BpParser.js');
const {FullDuplicates, ShowProspect, PreparateTable, SemiDuplicates} = require('../checkduplicates.js');

const vg = require('vega');
const vegalite = require('vega-lite');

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

	// duplicates
	.command('duplicates', 'Check duplicates in <file> and merge remarks')
	.argument('<file>', 'The file to check for duplicates')
	.option('-s, --showDuplicates', 'log the duplicates found', { validator : cli.BOOLEAN, default: false })
	.action(({args, options, logger}) => {
		console.log("Checking duplicates in file: "+args.file);
		fs.readFile(args.file, 'utf8', function (err,data) {
			if (err) {
				return logger.warn(err);
			}
			let fullduplicates = FullDuplicates(data);

			if(fullduplicates.length === 0){
				logger.info("No full duplicates found in the file".green);
			}else{
				logger.info("Full duplicates found positions: ");
				for(let i = 0; i < fullduplicates.length; i++){
					logger.info("Duplicate group "+(i+1)+": "+fullduplicates[i].join(", "));
				}

				//Option showDuplicates
				if(options.showDuplicates){
					logger.info("Full duplicates found details: ");
					for(let i=0; i<fullduplicates.length;i++){
						logger.info("Duplicate group "+(i+1)+": ");
						for(j=0;j<fullduplicates[i].length;j++){
							let prospect = ShowProspect(data, fullduplicates[i][j]);
							logger.info(JSON.stringify(prospect, null, 2));
						}
					}
				}
			}

			let semiduplicates = SemiDuplicates(data);
			if(semiduplicates.length === 0){
				logger.info("No semi duplicates found in the file".green);
			}else{
				logger.info("Semi duplicates found positions: ");
				for(let i = 0; i < semiduplicates.length; i++){
					logger.info("Duplicate group "+(i+1)+": "+semiduplicates[i].join(", "));
					logger.info("For the company: "+ShowProspect(data, semiduplicates[i][0]).company);
				}

				//Option showDuplicates
				if(options.showDuplicates){
					logger.info("Semi duplicates found details: ");
					for(let i=0; i<semiduplicates.length;i++){
						logger.info("Duplicate group "+(i+1)+": ");
						for(j=0;j<semiduplicates[i].length;j++){
							let prospect = ShowProspect(data, semiduplicates[i][j]);
							logger.info(JSON.stringify(prospect, null, 2));
						}
					}
				}
			}
		});
			
	})


cli.run(process.argv.slice(2));