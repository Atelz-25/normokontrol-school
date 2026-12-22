const fs = require('node:fs');
const path = require('node:path');
const site = path.resolve(__dirname, '../dist');
const out = path.resolve(__dirname, '../../dist');
for (const entry of ['index.html','style.css','app.js','docx.js','checker.js','icons.js','assets/template.docx']) {
  if (!fs.statSync(path.join(site,entry)).size) throw Error(entry);
}
fs.cpSync(site,out,{recursive:true});
