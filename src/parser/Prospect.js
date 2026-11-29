var Prospect = function(name, firstName, company, role, email, phone1, remark, phone2){
	this.name = name;
	this.firstName = firstName;
	this.company = company;
	this.role = role;
    this.email = email;
    this.phone1 = phone1;
    this.remark = remark;
	this.phone2 = phone2 || "";
}

module.exports = Prospect;