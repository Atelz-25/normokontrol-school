// Synthetic, local DOCX fixtures. None of the user's files are needed to run the tests.
const fs=require('node:fs');
const path=require('node:path');
const JSZip=require('jszip');
const template=fs.readFileSync(path.join(__dirname,'../dist/assets/template.docx'));
const goodName='Иванов, И. Пояснительная записка.docx';
const contents=['Содержание','Введение','Основная часть','Теоретическая часть','Практическая часть','Заключительная часть','Литература','Приложения'];
const refs=['Андреев А. Первая запись','Быков Б. Вторая запись','Гаврилова В. Третья запись','Орлова Л. Четвёртая запись','Яковлев Я. Пятая запись'];
const para=(text,p='',r='')=>'<w:p><w:pPr><w:pStyle w:val="Essay"/>'+p+'</w:pPr><w:r><w:rPr>'+r+'</w:rPr><w:t xml:space="preserve">'+text+'</w:t></w:r></w:p>';
const before='<w:pageBreakBefore/>';
const sample='Во время проекта мы составили карту прогулочных маршрутов по городу.';
const pageBreak='<w:p><w:pPr><w:pStyle w:val="Essay"/></w:pPr><w:r><w:br w:type="page"/></w:r></w:p>';
const normalStyles='<w:style w:type="paragraph" w:styleId="Main"><w:name w:val="Base paragraph"/><w:pPr><w:spacing w:before="0" w:after="0" w:line="360" w:lineRule="auto"/><w:ind w:firstLine="624"/><w:jc w:val="both"/></w:pPr><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="24"/></w:rPr></w:style>'+
 '<w:style w:type="paragraph" w:styleId="Essay"><w:name w:val="Essay"/><w:basedOn w:val="Main"/></w:style>'+
 '<w:style w:type="character" w:styleId="BadFont"><w:name w:val="Bad Font"/><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="22"/></w:rPr></w:style>';
async function docx(options={}) {
  const zip=await JSZip.loadAsync(template);
  const read=name=>zip.file(name).async('text');
  let doc=await read('word/document.xml');
  let style=await read('word/styles.xml');
  let props=await read('docProps/app.xml');
  let footer=await read('word/footer2.xml');
  style=style.replace('</w:styles>',normalStyles+'</w:styles>');
  const fields=['Прогулки по городу','Иванов Иван Иванович','9А','Примерова Анна Петровна','Учитель географии','2026',
    'Прогулки по городу','География','Практический','Готовые карты не учитывают время школьных перемен.','Ученики смогут выбрать короткий маршрут.',
    'Создать карту прогулок.', 'Выбрать улицы.', 'Собрать сведения.', 'Пройти маршруты.', 'Измерить время.', 'Нанести точки на карту.',
    'Сверить расстояния.', 'Подготовить карту.', 'Сентябрь', 'Май', 'Карта, блокнот и телефон.', 'На карте показаны короткие маршруты для прогулок.',
    'Карта прогулочных маршрутов.', 'Дополнительные расходы не нужны.'];
  let index=0;
  doc=doc.replace(/\[[^\]\n<>]+\]/gu,()=>fields[index++]);
  if(index!==fields.length) throw Error('Template slots changed');
  const headings=contents.slice();
  const refList=options.refs || refs;
  const wordHeading=(text,i)=>{
    if(i===options.skip) return '';
    const paragraph=para(text, (i===options.noBreak||options.breakRun?'':before)+'<w:jc w:val="center"/>','<w:b/>');
    return (options.breakRun?pageBreak:'')+paragraph;
  };
  let body=wordHeading('СОДЕРЖАНИЕ',0);
  body+=headings.slice(1).map((s,i)=>para(s+'</w:t><w:tab/><w:t>'+(i+4))).join('');
  body+=wordHeading('I. ВВЕДЕНИЕ',1);
  body+=options.sample??para(sample);
  body+=options.insert||'';
  body+=wordHeading('II.ОСНОВНАЯ ЧАСТЬ',2)+para('Работа состояла из двух частей.');
  body+=wordHeading(options.swap?'Практическая часть':'II.I.ТЕОРЕТИЧЕСКАЯ ЧАСТЬ',3)+para('Сначала изучили карту города.');
  body+=wordHeading(options.swap?'Теоретическая часть':'II.II. ПРАКТИЧЕСКАЯ ЧАСТЬ',4)+para('Затем прошли по каждому маршруту.');
  if(!options.short) body+=para('После прогулки сверили записи и расстояния.',before);
  body+=wordHeading('III. ЗАКЛЮЧЕНИЕ',5)+para('На карте отметили три коротких маршрута.');
  body+=wordHeading('IV. ЛИТЕРАТУРА',6)+refList.map((s,i)=>para('['+(i+1)+'] '+s)).join('');
  if(!options.noAppendix) body+=wordHeading('V. Приложения',7)+para('Карта.');
  doc=doc.replace(/<\/w:tbl><w:p>[\s\S]*?<w:sectPr>/,'</w:tbl>'+body+'<w:sectPr>');
  props=props.replace('<Pages>2</Pages>','<Pages>'+(options.pages??11)+'</Pages>');
  const data={'word/document.xml':doc,'word/styles.xml':style,'docProps/app.xml':props,'word/footer2.xml':footer};
  for(const [name,xml] of Object.entries(data)) zip.file(name,xml);
  if(options.mutate) zip.file('word/document.xml', options.mutate(doc));
  if(options.style) zip.file('word/styles.xml',options.style(style));
  if(options.footer) zip.file('word/footer2.xml',options.footer(footer));
  if(options.omit) for(const name of options.omit)zip.remove(name);
  if(options.extra) for(const [name,contents] of Object.entries(options.extra)) zip.file(name,contents);
  return zip.generateAsync({type:'nodebuffer',compression:options.plain?'STORE':'DEFLATE'});
}
module.exports={docx,para,goodName,template,sample,refs};
