const {chromium}=require('playwright');
const {pathToFileURL} = require('node:url');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {docx,para,goodName,template,refs}=require('./fixtures.cjs');
const site=pathToFileURL(path.resolve(__dirname,'../dist/index.html')).href;
const url=process.argv[2] ? (/^https?:/.test(process.argv[2])?process.argv[2]:pathToFileURL(path.resolve(process.argv[2])).href) : site;
const mimeType='application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const payload=(buffer,name=goodName)=>({name,mimeType,buffer});
const errors=[];
let assertions=0;
function check(ok,label) {assert(ok,label);assertions++}
async function audit(page,label){
  if(!process.env.AXE)return;
  if(!await page.evaluate(()=>!!window.axe)) await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
  const issues=await page.evaluate(async()=>{
    const {violations}=await window.axe.run(document,{ runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}});
    return violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.slice(0,3).map(n=>[n.target,n.failureSummary])}));
  });
  if(issues.length) errors.push(label+' '+JSON.stringify(issues));else console.log(label+' WCAG audit passed');
}
async function drag(page,files) {
  await page.evaluate(({raw,mimeType})=>{
    const dataTransfer=new DataTransfer();
    for(const {base64,name} of raw)dataTransfer.items.add(new File([Uint8Array.from(atob(base64),c=>c.charCodeAt(0))],name,{type:mimeType}));
    const zone=document.querySelector('#drop');
    for(const event of ['dragenter','dragover','drop']) zone.dispatchEvent(new DragEvent(event,{bubbles:true,cancelable:true,dataTransfer}));
  },{raw:files.map(f=>({name:f.name,base64:f.buffer.toString('base64')})),mimeType});
}
async function run(){
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||(process.env.CI?undefined:'chrome')});
  const page=await browser.newPage({viewport:{width:1280,height:820},reducedMotion:'reduce',acceptDownloads:true});
  page.setDefaultTimeout(5000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{
    if(!/^(file|blob|data):/.test(r.url()) && (!/^https?:/.test(url)||!r.url().startsWith(new URL(url).origin)||r.method()!=='GET'))
      errors.push('Unexpected request '+r.method()+' '+r.url());
  });
  try {
    await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.testCopy=text;}}}));
    await page.goto(url);
    await page.evaluate(()=>document.fonts.ready);
    check(await page.evaluate(()=>Array.from(document.images).every(im=>im.complete&&im.naturalWidth>0)),'All images loaded');
    await audit(page,'Main view');
    await page.click('#nav-rules');
    check(await page.locator('.rule[open]').count()===1,'Rules anchor');
    await page.click('#expand-rules');
    check(await page.locator('.rule[open]').count()===5,'Expand rules');
    check((await page.innerText('#rule-list')).includes('Минимум 11 страниц'),'Rules');
    await audit(page,'Rules');
    await page.click('#expand-rules');
    check(await page.locator('.rule[open]').count()===0,'Collapse rules');
    await page.click('#nav-check');
    await page.click('.help-btn');
    check(await page.isVisible('#help-dialog'),'Help');
    await audit(page,'Help');
    await page.keyboard.press('Escape');
    await page.click('.paper.first');
    check(await page.isVisible('#sample-dialog'),'View sample');
    await page.keyboard.press('ArrowRight');
    check((await page.getAttribute('#page-image','alt')).startsWith('Паспорт'),'Page switch via keyboard');
    await page.click('#zoom-in');await page.click('#zoom-in');
    check(await page.isDisabled('#zoom-in'),'Zoom in');
    await page.click('#zoom-out');
    check(!await page.isDisabled('#zoom-in'),'Zoom out');
    await page.click('[data-page="0"]');
    check(await page.isDisabled('#zoom-out'),'Reset zoom');
    await audit(page,'Sample');
    const [download]=await Promise.all([page.waitForEvent('download'),page.click('.viewer-foot a')]);
    check(fs.readFileSync(await download.path()).equals(template),'Original DOCX template downloads intact');
    await page.click('#sample-dialog .close');
    const cases=[
      [Buffer.from('pdf'),'essay.pdf','только файлы'],
      [Buffer.alloc(0),'empty.docx','пуст'],
      [Buffer.from('not-a-docx-at-all'),'wrong.docx','Не удалось'],
      [await docx({omit:['word/document.xml']}),'a.docx','нет документа Word'],
      [await docx({mutate:()=>'<bad>'}),'broken.docx','Не удалось'],
      [await docx({mutate:s=>s.replace('<w:document','<!DOCTYPE foo><w:document')}),'wrong.docx','Не удалось'],
      [await docx({extra:{'word/vbaProject.bin':'fake'}}),'macro.docx','без макросов'],
      [Buffer.from([0xd0,0xcf,0x11,0xe0,...new Array(50).fill(0)]),'old.docx','паролем'],
    ];
    for(const [bytes,name,txt] of cases) {
      await page.setInputFiles('#file',payload(bytes,name));
      await page.waitForSelector('#problem');
      check((await page.innerText('#problem')).includes(txt),'Error for '+name);
      await page.click('#dismiss');
    }
    const valid=payload(await docx());
    await drag(page,[valid,valid]);
    check((await page.innerText('#problem')).includes('один документ'),'Multiple files');
    await page.click('#dismiss');
    await drag(page,[valid]);
    await page.waitForSelector('#report');
    check(await page.locator('.result').count()===15,'15 checks');
    check(await page.locator('.result .status.ok').count()===15,'All passed');
    await page.click('.filter[data-state="fix"]');
    check(await page.isVisible('.empty-result'),'No errors');
    await page.click('#clear');
    check(await page.isVisible('#start'),'Reset');
    check((await page.textContent('#doc-name'))==='' && (await page.textContent('#results'))==='','Reset clears name and results');
    const invalid=payload(await docx({short:true,pages:10,refs:refs.slice(0,3).reverse(),
      sample:para('    &lt;img src=x onerror=alert(1)&gt; После прогулки перепроверили карту.','<w:jc w:val="right"/>','<w:sz w:val="28"/>'),
      insert:para('Временный абзац','<w:ind w:firstLine="0"/>').repeat(12)}),'Учебный пример.docx');
    const [chooser]=await Promise.all([page.waitForEvent('filechooser'),page.click('#choose')]);
    await chooser.setFiles(invalid);
    await page.waitForSelector('#report');
    check(await page.isVisible('[data-check="font"] .finding'),'First error visible');
    check((await page.innerText('#report')).includes('<img src=x'),'Text-only quotes');
    check(!(await page.locator('#results img').count()),'No unsafe HTML');
    await page.click('[data-check="indent"] summary');
    await page.waitForSelector('[data-check="indent"] .finding');
    check(await page.locator('[data-check="indent"] .finding').count()===4,'Progressive disclosure');
    await page.click('[data-check="indent"] .result-info>.text-btn');
    check(await page.locator('[data-check="indent"] .finding').count()===13,'All fragments');
    await page.locator('[data-check="indent"] .copy').first().click();
    await page.getByText('Скопировано',{exact:true}).first().waitFor({state:'visible'});
    check((await page.evaluate(()=>window.testCopy)).includes('После прогулки'),'Copied correct fragment');
    await page.click('.filter[data-state="ok"]');
    check(await page.locator('.result .status.fix').count()===0,'Filtered');
    const [txt]=await Promise.all([page.waitForEvent('download'),page.click('#export')]);
    const saved=fs.readFileSync(await txt.path(),'utf8');
    check(saved.includes('Временный абзац')&&saved.includes('Титульный лист')&&saved.includes(goodName),'Full export despite active filter');
    await page.evaluate(()=>window.dispatchEvent(new Event('beforeprint')));
    check((await page.innerText('#print-root')).includes('Отступ первой строки'),'All issues in print view');
    await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
    await page.click('.filter[data-state="all"]');
    await audit(page,'Results');
    const [again]=await Promise.all([page.waitForEvent('filechooser'),page.click('#again')]);
    await again.setFiles(payload(Buffer.from('invalid'),'b.docx'));
    await page.waitForSelector('#problem');
    check((await page.innerText('#doc-name'))===invalid.name,'Invalid upload keeps previous results');
    await page.click('#dismiss');
    await page.setInputFiles('#file',valid);
    await page.waitForFunction(()=>document.querySelectorAll('.status.ok').length===15);
    check((await page.innerText('#doc-name'))===goodName,'Check second document');
    await page.setViewportSize({width:360,height:740});
    await page.setInputFiles('#file',payload(template,'А'.repeat(205)+'.docx'));
    await page.waitForFunction(()=>document.getElementById('doc-name').textContent.length>200);
    check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Long filename on phone');
    await page.click('#clear');
    await audit(page,'Mobile view');
    await page.click('#teacher');
    check(await page.locator('#file').evaluate(n=>n.multiple),'Choose several files');
    await drag(page,[invalid,valid,payload(Buffer.from('broken'),'=1+1.docx')]);
    await page.waitForSelector('#grades tr:nth-child(3)');
    check(await page.innerText('#grades tr:nth-child(2) td:nth-child(2)')==='100 / 100','Perfect score');
    check(await page.innerText('#grades tr:nth-child(3) td:nth-child(2)')==='—','Broken file not scored');
    const firstScore=await page.innerText('#grades tr:first-child td:nth-child(2)');
    check(parseInt(firstScore)>0&&parseInt(firstScore)<100,'Lower score');
    check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Mobile teacher view');
    await audit(page,'Teacher');
    await page.click('#sort');
    check((await page.innerText('#grades tr:first-child')).includes(goodName),'Sort scores');
    await page.click('#grades tr:nth-child(2) button');
    check((await page.innerText('#score'))===firstScore,'Score consistent in report');
    await page.click('#again + button:visible, .actions button:has-text("К списку работ")');
    check(await page.locator('#grades tr').count()===3,'Return to list');
    const [csv]=await Promise.all([page.waitForEvent('download'),page.click('#csv')]);
    const sheet=fs.readFileSync(await csv.path(),'utf8');
    check(sheet.includes(goodName)&&sheet.includes("'=1+1.docx"),'CSV escape');
    await page.setInputFiles('#file',[valid,invalid]);
    await page.waitForSelector('#grades tr:nth-child(5)');
    await page.click('#erase');
    check(await page.locator('#grades tr').count()===0,'Clear batch');
    await page.click('#student');
    check(!await page.locator('#file').evaluate(n=>n.multiple),'Single mode restored');
    for(const width of [320,360,371,390,414,440,600,744,750,751,760,812,922,1024,1366,1440,1920]){
      await page.setViewportSize({width,height:840});
      check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Layout for width '+width);
      await page.click('.paper.second');
      check(await page.evaluate(()=>{const dialog=document.getElementById('sample-dialog');return dialog.scrollWidth<=dialog.clientWidth+2}),'Preview for width '+width);
      await page.keyboard.press('Escape');
    }
    console.log(assertions+' interaction and layout checks');
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
