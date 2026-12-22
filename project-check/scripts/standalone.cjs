// Produce a portable version with no third-party URLs or build dependencies.
const fs = require('node:fs');
const path = require('node:path');
const source = path.join(__dirname, '../dist');
const target = path.resolve(process.argv[2] || 'ПроектЧек.html');
const file = name => fs.readFileSync(path.join(source, name));
const text = name => file(name).toString('utf8');
const types = {
  svg:'image/svg+xml', webp:'image/webp', woff2:'font/woff2',
  docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
};
const data = name => 'data:'+types[path.extname(name).slice(1)]+';base64,'+file(name).toString('base64');
let output = text('index.html').replace('<link rel="stylesheet" href="./style.css">',()=>'<style>\n'+text('style.css')+'\n</style>');
const scripts=[];
output=output.replace(/<script src="\.\/(.+?\.js)" defer><\/script>/g,(_,p)=>{
  scripts.push('<script>\n'+text(p)+'\n</script>');
  return '';
});
output=output.replace('</body>',()=>scripts.join('\n')+'\n</body>');
for (const name of fs.readdirSync(path.join(source,'assets'))) {
  if (types[path.extname(name).slice(1)]) output=output.replaceAll('./assets/'+name,data('assets/'+name));
}
for (const name of ['Onest','Lucide']) {
  output+='\n<!-- '+name+'\n'+text('assets/'+name+'-LICENSE.txt').replaceAll('--','- -')+'\n-->\n';
}
if(output.includes('./assets/') || output.includes('<script src=') || output.includes('stylesheet')) throw Error('Unbundled dependency');
if(path.resolve(source,'index.html')===target) throw Error('Choose a different target directory.');
fs.writeFileSync(target,output);
console.log(path.basename(target),Buffer.byteLength(output),'bytes');
