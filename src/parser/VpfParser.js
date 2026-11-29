var Prospect = require('./Prospect');

var VpfParser = function(sTokenize, sParsedSymb){
	this.parsedProspects = [];
	this.showTokenize = sTokenize;
	this.showParsedSymbols = sParsedSymb;
	this.errorCount = 0;
	this.domain = "";
}

VpfParser.prototype.tokenize = function(data){
	return data.replace(/^\uFEFF/, "").split(/\r\n?|\n/).reduce(function(tokens, line){
		if(!line.trim()){
			return tokens;
		}
		var separator = line.indexOf(":");
		if(separator < 0){
			tokens.push(line.trim());
		}else{
			tokens.push(line.slice(0, separator).trim());
			tokens.push(line.slice(separator + 1).trim());
		}
		return tokens;
	}, []);
}

VpfParser.prototype.parse = function(data){
	this.parsedProspects = [];
	this.errorCount = 0;
	this.domain = "";
	var input = this.tokenize(data);
	if(this.showTokenize){
		console.log(input);
	}
	return this.listProspects(input);
}

VpfParser.prototype.errMsg = function(msg, input){
	this.errorCount++;
	console.log("Parsing Error ! on "+input+" -- msg : "+msg);
}

VpfParser.prototype.next = function(input){
	var value = input.shift();
	if(this.showParsedSymbols){
		console.log(value);
	}
	return value;
}

VpfParser.prototype.expect = function(symbol, input){
	if(input[0] !== symbol){
		this.errMsg("symbol "+symbol+" doesn't match", input);
		return false;
	}
	this.next(input);
	return true;
}

VpfParser.prototype.field = function(input, label, allowEmpty){
	if(!this.expect(label, input)){
		return null;
	}
	if(!input.length || input[0] === "END"){
		this.errMsg("valeur manquante pour "+label, input);
		return null;
	}
	var value = this.next(input);
	if(!allowEmpty && !value){
		this.errMsg("valeur manquante pour "+label, input);
		return null;
	}
	return value;
}

VpfParser.prototype.listProspects = function(input){
	if(!this.expect("### Domaine", input)){
		return false;
	}
	if(!input.length || !input[0] || input[0] === "END"){
		this.errMsg("Domaine manquant", input);
		return false;
	}
	this.domain = this.next(input);

	while(input.length && input[0] !== "END"){
		var prospect = this.prospect(input);
		if(!prospect){
			return false;
		}
		this.parsedProspects.push(prospect);
	}
	if(!this.expect("END", input)){
		return false;
	}
	if(input.length){
		this.errMsg("contenu après END", input);
		return false;
	}
	return true;
}

VpfParser.prototype.prospect = function(input){
	var name = this.field(input, "Nom");
	if(name === null){ return null; }
	var firstName = this.field(input, "Prénom");
	if(firstName === null){ return null; }
	var company = this.field(input, "Entreprise");
	if(company === null){ return null; }
	var role = this.field(input, input[0] === "Fonction" ? "Fonction" : "Role");
	if(role === null){ return null; }
	var email = this.field(input, "Email");
	if(email === null){ return null; }
	if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){
		this.errMsg("Email invalide", input);
		return null;
	}
	var phone1 = this.field(input, "Téléphone1");
	if(phone1 === null){ return null; }
	if(!/^\d{10,11}$/.test(phone1)){
		this.errMsg("Téléphone 1 invalide", input);
		return null;
	}
	var phone2 = "";
	if(input[0] === "Téléphone2"){
		phone2 = this.field(input, "Téléphone2", true);
		if(phone2 === null){ return null; }
	}
	var remark = this.field(input, "Remarque", true);
	if(remark === null){ return null; }
	return new Prospect(name, firstName, company, role, email, phone1, remark, phone2);
}

module.exports = VpfParser;
