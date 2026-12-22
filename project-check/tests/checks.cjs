const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {docx,para,goodName,template,sample,refs}=require('./fixtures.cjs');
const url=pathToFileURL(path.resolve(__dirname,'../dist/index.html')).href;
const changed=(from,to)=>s=>{assert(s.includes(from),from);return s.replace(from,to)};
const cases=[
  ['matches every rule',{},null],
  ['uncompressed zip',{plain:true},null],
  ['Ctrl+Enter in separate paragraphs',{breakRun:true},null],
  ['valid filename with a hyphen',{name:'Ким-Иванов, И. Пояснительная записка.docx'},null],
  ['no appendix required',{noAppendix:true},null],
  ['left margin',{mutate:changed('w:left="1701"','w:left="851"')},'margins'],
  ['right margin',{mutate:changed('w:right="567"','w:right="800"')},'margins'],
  ['top margin',{mutate:changed('w:top="1134"','w:top="800"')},'margins'],
  ['bottom margin',{mutate:changed('w:bottom="1134"','w:bottom="567"')},'margins'],
  ['title signature',{mutate:changed('Работа допущена к защите','Допущен к защите')},'title'],
  ['title school centered',{mutate:changed('<w:jc w:val="center"/>','<w:jc w:val="right"/>')},'title'],
  ['title position',{mutate:changed('w:before="1932"','w:before="42"')},'title'],
  ['cover shifted horizontally',{mutate:changed('w:left="432"','w:left="1490"')},'title'],
  ['cover extra top gap',{mutate:changed('<w:body>','<w:body><w:p/>')},'title'],
  ['page size of cover',{mutate:changed('w:h="16838"','w:h="12000"')},'title'],
  ['page size of passport',{mutate:changed('w:w="11906"','w:w="12708"')},'passport'],
  ['passport name',{mutate:changed('Учебный предмет','Предмет')},'passport'],
  ['passport row size',{mutate:changed('w:val="1155"','w:val="510"')},'passport'],
  ['passport grid',{mutate:changed('w:gridCol w:w="3715"','w:gridCol w:w="4300"')},'passport'],
  ['passport border',{mutate:changed('<w:top w:val="single"','<w:top w:val="nil"')},'passport'],
  ['vertically merged passport cells',{mutate:changed('<w:tcBorders>','<w:vMerge w:val="restart"/><w:tcBorders>')},'passport'],
  ['direct font override',{sample:para(sample,'','<w:rFonts w:hAnsi="Arial"/>')},'font'],
  ['run font through named style',{sample:para('Текст') .replace('</w:p>','<w:r><w:rPr><w:rStyle w:val="BadFont"/></w:rPr><w:t>ошибка</w:t></w:r></w:p>')},'font'],
  ['font size',{sample:para(sample,'','<w:sz w:val="28"/>')},'font'],
  ['wrong line spacing',{sample:para(sample,'<w:spacing w:line="240"/>')},'spacing'],
  ['before and after',{sample:para(sample,'<w:spacing w:before="120" w:after="120"/>')},'spacing'],
  ['whole style changed',{style:changed('w:line="360" w:lineRule="auto"/><w:ind w:firstLine="624"','w:line="240" w:lineRule="auto"/><w:ind w:firstLine="624"')},'spacing'],
  ['no first line indent',{sample:para(sample,'<w:ind w:firstLine="0"/>')},'indent'],
  ['indent with tab',{sample:para(sample).replace('<w:t ','<w:tab/><w:t ')},'indent'],
  ['indent with spaces',{sample:para('   '+sample)},'indent'],
  ['alignment',{sample:para(sample,'<w:jc w:val="left"/>')},'align'],
  ['short centered paragraph',{sample:para('Короткий абзац','<w:jc w:val="center"/>')},'align'],
  ['table of contents still checked for font',{mutate:changed('<w:t xml:space="preserve">Введение</w:t><w:tab/>','<w:t xml:space="preserve">Введение</w:t></w:r><w:r><w:rPr><w:sz w:val="36"/></w:rPr><w:tab/>')},'font'],
  ['empty lines',{insert:para('')+para(' ')},'empty'],
  ['repeated manual breaks',{sample:para('Это фрагмент</w:t><w:br/><w:br/><w:t>с пробелом')},'empty'],
  ['embedded object is not empty',{insert:'<w:p><w:r><w:drawing/></w:r></w:p>'},null],
  ['wrong heading order',{swap:true},'order'],
  ['manual TOC is not a real heading',{skip:4},'order'],
  ['no page break before theory',{noBreak:3},'starts'],
  ['footer aligned on right',{footer:changed('<w:jc w:val="center"','<w:jc w:val="right"')},'numbers'],
  ['unused tab stop should not affect footer',{footer:changed('<w:tab w:val="center"','<w:tab w:val="right"')},null],
  ['number on first page',{mutate:changed('<w:titlePg/>','')},'numbers'],
  ['no PAGE field',{footer:changed('>PAGE<','>NUMPAGES<')},'numbers'],
  ['short document',{short:true,pages:10},'length'],
  ['metadata absent, ten boundary markers',{omit:['docProps/app.xml']},null],
  ['insufficient pagination evidence',{short:true,omit:['docProps/app.xml']},'length','review'],
  ['insufficient references',{refs:refs.slice(0,4)},'sources'],
  ['wrong order of sources',{refs:refs.slice().reverse()},'sorting'],
  ['simple PAGE field',{footer:s=>s.replace(/<w:r>[\s\S]*?<\/w:p>/,'<w:fldSimple w:instr=" PAGE "><w:r><w:t>2</w:t></w:r></w:fldSimple></w:p>')},null],
  ['filename missing initial',{name:'Иванов, Пояснительная записка.docx'},'filename'],
  ['name without comma',{name:'Иванов И. Пояснительная записка.docx'},'filename'],
  ['extra whitespace in name',{name:'Иванов,  И. Пояснительная записка.docx'},'filename']
];

async function run() {
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||(process.env.CI?undefined:'chrome')});
  const failures=[];
  try {
    const page=await browser.newPage();
    page.on('pageerror',e=>failures.push(e.message));
    await page.goto(url);
    await page.evaluate(()=>document.fonts.ready);
    for (const [description,options,id,status='fix'] of cases) {
      try {
        const bytes=await docx(options);
        const report=await page.evaluate(async ({base64,name})=>{
          const buf=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
          const doc=await WordFile.read(new File([buf],name));
          return ProjectCheck.analyze(doc);
        },{base64:bytes.toString('base64'),name:options.name||goodName});
        const issues=report.checks.filter(c=>c.status!=='ok');
        if(!id) assert.deepEqual(issues.map(c=>[c.id,c.summary]),[]);
        else {
          const c=report.checks.find(c=>c.id===id);
          assert.equal(c.status,status, JSON.stringify([id,c.status,c.summary]));
          assert.equal(c.issues.length>0,true);
          if(id==='filename')assert.equal(report.suggestedName,goodName);
        }
      }catch(e) {failures.push(description+' — '+e.message);}
    }
  }finally{await browser.close()}
  console.log(cases.length+' DOCX tests. Failures: '+failures.length);
  if(failures.length) {console.error(failures.join('\n'));process.exitCode=1;}
}
run().catch(e=>{console.error(e);process.exitCode=1});
