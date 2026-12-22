(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const $$ = selector => Array.from(document.querySelectorAll(selector));
  function el(tag,classes,text) {
    const e=document.createElement(tag);
    if(classes) e.className=classes;
    if(text!=null) e.textContent=text;
    return e;
  }
  function icon(name,classes='') {
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    for(const [key,value] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-linecap':'round','stroke-linejoin':'round',class:'icon '+classes,'aria-hidden':'true'}))
      svg.setAttribute(key,value);
    // Only prepackaged SVG paths are allowed here. Document text uses textContent.
    svg.innerHTML=window.glyphs[name];
    return svg;
  }
  for(const holder of $$('[data-icon]')) holder.replaceWith(icon(holder.dataset.icon,holder.className));
  function button(label,fn,classes='text-btn') {
    const b=el('button',classes,label);
    b.type='button'; b.addEventListener('click',fn);
    return b;
  }
  const check=window.ProjectCheck;
  const {ending,issueCount}=check;
  const rule=id=>check.checks.find(c=>c[0]===id);
  const requirementGroups=[
    {name:'Параметры страницы',icon:'Ruler',color:'blue',description:'Поля, нумерация и объём работы',ids:['margins','numbers','length']},
    {name:'Текст и абзацы',icon:'Type',color:'violet',description:'Шрифт, интервалы, отступы и выравнивание',ids:['font','spacing','indent','align','empty']},
    {name:'Структура проекта',icon:'Layers3',color:'mint',description:'Титульный лист, паспорт и порядок разделов',ids:['title','passport','order','starts']},
    {name:'Список литературы',icon:'BookOpen',color:'orange',description:'Количество источников и алфавитный порядок',ids:['sources','sorting']},
    {name:'Имя файла',icon:'FilePenLine',color:'rose',description:'Иванов, И. Пояснительная записка.docx',ids:['filename']}
  ];
  const ruleList=$('#rule-list'), expandRules=$('#expand-rules');
  function modeLabel() {
    const all=$$('.rule').every(d=>d.open);
    expandRules.setAttribute('aria-expanded',String(all));
    expandRules.replaceChildren(all?'Свернуть всё':'Развернуть всё',icon(all?'FoldVertical':'UnfoldVertical'));
  }
  for(const group of requirementGroups) {
    const details=el('details','rule'), summary=el('summary');
    const square=el('span','rule-icon '+group.color);
    square.append(icon(group.icon));
    summary.append(square,el('span','rule-title',group.name),el('span','rule-description',group.description),icon('ChevronDown','chevron'));
    const info=el('div','rule-info'), fields=el('dl');
    for(const id of group.ids) {
      const [,title,description]=rule(id);
      const dd=el('dd'), dt=el('dt','',title);
      if(id==='order') {
        const ol=el('ol','part-list');
        check.names.forEach((n,i)=>ol.append(el('li','',n+(i===8?' (если есть)':''))));
        dd.append(ol);
      } else {
        dd.append(el('p','',description));
        if(id==='filename') dd.append(el('p','',group.description));
        if(id==='title'||id==='passport') {
          const link=button('Открыть образец',()=>viewSample(id==='title'?0:1));
          link.prepend(icon('Eye'));dd.append(link);
        }
        if(id==='indent') dd.append(el('p','','Это правило относится к обычным абзацам основного текста. Заголовки и пункты списков проверяются отдельно от них.'));
        if(id==='spacing') dd.append(el('p','','Для титульного листа и паспорта действуют интервалы из образца.'));
      }
      fields.append(dt,dd);
    }
    info.append(fields);details.append(summary,info);
    details.addEventListener('toggle',modeLabel);
    ruleList.append(details);
  }
  expandRules.addEventListener('click',()=>{
    const open=expandRules.getAttribute('aria-expanded')!=='true';
    for(const d of $$('.rule')) d.open=open;
    modeLabel();
  });

  const viewer=$('#sample-dialog'), help=$('#help-dialog'), preview=$('.preview'), img=$('#page-image');
  let zoom=1, currentPage=0;
  function setZoom(value) {
    zoom=Math.max(1,Math.min(3,value));
    $('#zoom-out').disabled=zoom===1;
    $('#zoom-in').disabled=zoom===3;
    img.classList.toggle('zoomed',zoom>1);
    img.style.width=zoom===1?'':zoom===2?'155%':'225%';
    preview.scrollTop=0;
    preview.scrollLeft=(preview.scrollWidth-preview.clientWidth)/2;
    $('#page-info').textContent='Страница '+(currentPage+1)+' из 2';
  }
  function viewSample(page) {
    currentPage=page;
    img.src=page?'./assets/passport.webp':'./assets/title.webp';
    img.alt=page?'Паспорт проекта. В таблице 11 строк. '+check.rows.join('. '):
      'Титульный лист. Название школы, тема проекта, автор и класс, руководитель, строки даты и допуска к защите, город и год.';
    $$('[data-page]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.page)===page)));
    if(!viewer.open) viewer.showModal();
    setZoom(1);
  }
  for(const b of $$('[data-sample]')) b.addEventListener('click',()=>viewSample(Number(b.dataset.sample)));
  for(const b of $$('[data-page]')) b.addEventListener('click',()=>viewSample(Number(b.dataset.page)));
  $('#zoom-in').addEventListener('click',()=>setZoom(zoom+1));
  $('#zoom-out').addEventListener('click',()=>setZoom(zoom-1));
  img.addEventListener('click',()=>setZoom(zoom>1?1:2));
  viewer.addEventListener('keydown',e=>{
    if(zoom>1) return;
    if(e.key==='ArrowRight'||e.key==='ArrowLeft') {
      e.preventDefault();viewSample(1-currentPage);$('[data-page="'+currentPage+'"]').focus();
    }
  });
  for(const b of $$('[data-help]')) b.addEventListener('click',()=>help.showModal());
  for(const b of $$('[data-close]')) b.addEventListener('click',()=>b.closest('dialog').close());
  for(const dialog of [viewer,help]) dialog.addEventListener('click',e=>{
    if(e.target!==dialog) return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) dialog.close();
  });

  const rules=$('#rules');
  function setCurrent(isRules) {
    const curr=isRules?'#nav-rules':'#nav-check',other=isRules?'#nav-check':'#nav-rules';
    if(!$(curr).hasAttribute('aria-current')) {
      $(curr).setAttribute('aria-current','page');
      $(other).removeAttribute('aria-current');
    }
  }
  const behavior=()=>matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth';
  $('#nav-rules').addEventListener('click',e=>{
    e.preventDefault();
    if(!$('.rule[open]')) $('.rule').open=true;
    rules.scrollIntoView({block:'start',behavior:behavior()}); setCurrent(true);
    if(e.detail===0) $('.rule summary').focus({preventScroll:true});
  });
  function top(instant=false) {
    window.scrollTo({top:0,behavior:instant?'instant':behavior()});setCurrent(false);
  }
  for(const a of $$('a[href="#check"]')) a.addEventListener('click',e=>{
    e.preventDefault();top();
    if(e.detail===0) ($( '#start').hidden?$('#report-title'):$('#choose')).focus({preventScroll:true});
  });
  window.addEventListener('scroll',()=>{
    const rect=rules.getBoundingClientRect();
    const end=window.scrollY+window.innerHeight>=document.documentElement.scrollHeight-4;
    setCurrent(window.scrollY>10 && (rect.top<=160 || (end && rect.top<innerHeight/2)));
  },{passive:true});


  const start=$('#start'), report=$('#report'), results=$('#results'), filters=$('#filters');
  const states={
    all:{name:'Все проверки',icon:'ListChecks'},
    fix:{name:'Исправить',icon:'CircleAlert'},
    review:{name:'Сверить',icon:'TriangleAlert'},
    ok:{name:'В порядке',icon:'CircleCheck'}
  };
  let current=null;
  const notice=$('#notice');
  const total=(r,state)=>r.checks.filter(c=>state==='all'||c.status===state).length;
  const byPriority=r=>[...r.checks].sort((a,b)=>Object.keys(states).indexOf(a.status)-Object.keys(states).indexOf(b.status));
  function facts(r) {
    const page=r.pages;
    return [
      ['Files',page.verified?page.pages+' стр. по данным файла':page.minimum>1?'Не менее '+page.minimum+' стр.':'Объём нужно сверить'],
      ['ScanText',r.words.toLocaleString('ru-RU')+' '+ending(r.words,'слово','слова','слов')],
      ['ListTree',r.parts+' '+ending(r.parts,'раздел','раздела','разделов')],
      ['BookOpen',r.sources+' '+ending(r.sources,'источник','источника','источников')]
    ];
  }
  function limitations(r) {
    const parts=[
      r.pages.verified?'Число страниц взято из сохранённых свойств DOCX.':'В файле нет надёжного счётчика страниц. Сверьте объём в Word.',
      r.pages.exactLocations?'Номера страниц определены по разрывам в файле.':'Разбивка на страницы неполная. Для поиска используйте фрагменты текста и Ctrl+F.',
      'Абзацы пронумерованы с начала документа, включая пустые строки, без ячеек таблиц.',
      'Точные переносы строк и внешний вид первых двух страниц сверьте с образцом в Word.'
    ];
    if(r.hasRevisions) parts.push('В файле есть правки. Проверен текст с учётом вставок и удалений.');
    return parts.join(' ');
  }
  function copyButton(text,label) {
    const b=button('',async()=>{
      let success=false;
      try {
        await navigator.clipboard.writeText(text);
        success=true;
      } catch {
        const field=el('textarea','sr');field.value=text;
        document.body.append(field);field.select();
        try {success=document.execCommand('copy');} catch {}
        field.remove();b.focus({preventScroll:true});
      }
      const message=success?'Скопировано':'Скопируйте текст вручную';
      b.replaceChildren(icon(success?'Check':'Info'),message);
      notice.textContent=message;
      setTimeout(()=>b.replaceChildren(icon('Copy'),label),2200);
    },'copy text-btn');
    b.append(icon('Copy'),label);
    return b;
  }
  function issueRow(issue,canCopy) {
    const row=el('div','finding '+issue.type);
    row.append(el('strong','',(issue.type==='review'?'Сверьте вручную · ':'')+issue.where));
    row.append(el('p','',issue.problem));
    if(issue.quote) {
      row.append(el('q','',issue.quote));
      if(canCopy) row.append(copyButton(issue.quote.replace(/…$/u,''),'Скопировать фрагмент'));
    }
    return row;
  }
  function entryDetails(entry) {
    const box=el('div','result-info');
    const expected=el('p');
    expected.append(el('strong','','По требованиям школы'),entry.rule);
    box.append(expected);
    const list=el('div','findings');
    if(entry.issues.length) {
      let shown=0;
      const more=button('',()=>{
        addIssues(20);
        if(!more.isConnected) list.lastChild?.focus({preventScroll:true});
      });
      function addIssues(amount) {
        const next=Math.min(entry.issues.length,shown+amount);
        for(;shown<next;shown++) list.append(issueRow(entry.issues[shown],entry.id!=='filename'));
        const remaining=entry.issues.length-shown;
        if(remaining) more.textContent='Показать ещё '+Math.min(remaining,20)+' из '+remaining;
        else more.remove();
      }
      box.append(list,more);
      addIssues(4);
      const tip=el('div','recommendation');
      tip.append(el('h3','',entry.status==='fix'?'Как исправить в Word':'Что проверить в Word'),el('p','',entry.advice));
      if(entry.id==='filename') {
        tip.querySelector('h3').textContent='Как переименовать файл';
        if(current.suggestedName) tip.append(copyButton(current.suggestedName,'Скопировать имя файла'));
      }
      if(entry.id==='title'||entry.id==='passport') {
        const compare=button('Сверить с образцом',()=>viewSample(entry.id==='title'?0:1));compare.prepend(icon('Eye'));tip.append(compare);
      }
      if(entry.id==='order') {
        const ol=el('ol','part-list');
        check.names.forEach((name,i)=>ol.append(el('li','',name+(i===8?' (если есть)':''))));
        tip.append(ol);
      }
      box.append(tip);
    } else if(entry.id==='title'||entry.id==='passport') {
      const compare=button('Посмотреть образец',()=>viewSample(entry.id==='title'?0:1));
      compare.prepend(icon('Eye'));box.append(compare);
    }
    return box;
  }
  function resultRow(entry,open=false) {
    const details=el('details',entry.issues.length===1?'result single':'result');
    details.dataset.check=entry.id;
    const sum=el('summary'), mark=el('span','mark '+entry.status);
    mark.append(icon(states[entry.status].icon));
    const label=el('span','result-label');
    label.append(el('span','result-name',entry.title),el('span','summary-text',entry.summary));
    const status=el('span','status '+entry.status,states[entry.status].name);
    sum.append(mark,label,status,icon('ChevronDown','chevron'));
    details.append(sum);
    function fill(){if(!details.querySelector('.result-info')) details.append(entryDetails(entry));}
    if(open) {fill();details.open=true;}
    details.addEventListener('toggle',()=>{ if(details.open) fill(); });
    return details;
  }
  function showFilter(state) {
    const entries=byPriority(current).filter(e=>state==='all'||e.status===state);
    results.replaceChildren(...entries.map((entry,i)=>resultRow(entry,i===0&&entry.status!=='ok')));
    if(!entries.length) {
      const message={fix:'Ошибок по проверенным требованиям нет.',review:'Нет отдельных требований для ручной проверки.',ok:'Пока нет требований, которые удалось подтвердить.'};
      results.append(el('p','empty-result',message[state]));
    }
    $$('.filter').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.state===state)));
    notice.textContent='Показано требований — '+entries.length+'.';
  }
  function renderReport(r) {
    current=r;
    problem.hidden=true;
    $('#score').textContent=grade(r);
    $('#again').hidden=teacher;
    $('#clear').textContent=teacher?'Назад к списку':'Сбросить проверку';
    if(teacher) $('#again').before(back);
    back.hidden=!teacher;
    start.hidden=true; report.hidden=false;
    $('#doc-name').textContent=r.name;
    $('#facts').replaceChildren(...facts(r).map(([name,text])=>{
      const item=el('span','fact');item.append(icon(name),text);return item;
    }));
    filters.replaceChildren(...Object.entries(states).map(([id,state])=>{
      const n=total(r,id);
      const filter=button(id==='fix'?'С ошибками':state.name,()=>showFilter(id),'filter');
      filter.append(' ',el('span','count',n),el('span','sr',' '+ending(n,'проверка','проверки','проверок')));
      filter.dataset.state=id;
      return filter;
    }));
    $('#disclaimer').textContent=limitations(r);
    showFilter('all');
    notice.textContent='Проверка завершена. Требований с ошибками — '+total(r,'fix')+'. Для ручной проверки — '+total(r,'review')+'.';
    top(true);$('#report-title').focus({preventScroll:true});
  }

  // Both exports include all findings, regardless of the active filter or collapsed rows.
  function reportContent(r) {
    const parts=[];
    const add=(tag,t,cls='')=>parts.push([tag,t,cls]);
    add('h1','ПроектЧек — результаты проверки');
    add('p',r.name);
    add('p','Оформление — '+grade(r)+'. '+formula);
    add('p',facts(r).map(f=>f[1]).join(' · '));
    add('p','Всего проверок — '+r.checks.length+'. С ошибками — '+total(r,'fix')+
      '. Для ручной сверки — '+total(r,'review')+'. Без замечаний — '+total(r,'ok')+'.');
    for(const c of byPriority(r)) {
      add('h2',c.title+' · '+states[c.status].name+(c.issues.length?' · '+issueCount(c.issues.length):''));
      add('p',c.rule);
      if(!c.issues.length) add('p',c.summary);
      else {
        for(const item of c.issues) {
          add('p',(item.type==='review'?'Сверить · ':'')+item.where+'. '+item.problem+(item.quote?' «'+item.quote+'»':''),'print-issue');
        }
        add('p',c.advice);
        if(c.id==='order') add('p',check.names.join(' → ')+' (если есть).');
      }
    }
    add('small',limitations(r));
    return parts;
  }
  $('#export').addEventListener('click',()=>{
    if(!current) return;
    const content=reportContent(current).map(([tag,t])=>(tag==='h2'?'\r\n':'')+t).join('\r\n');
    const url=URL.createObjectURL(new Blob(['\ufeff',content],{type:'text/plain;charset=utf-8'}));
    const link=el('a');link.href=url;link.download='Отчёт — '+current.name.replace(/\.docx$/i,'').slice(0,100)+'.txt';
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),20000);
    notice.textContent='Создан полный отчёт в формате TXT.';
  });
  function removePrint(){ $('#print-root')?.remove(); }
  window.addEventListener('beforeprint',()=>{
    removePrint();
    if(!current) return;
    const root=el('article');root.id='print-root';
    for(const [tag,value,cls] of reportContent(current)) root.append(el(tag,cls,value));
    document.body.append(root);
  });
  window.addEventListener('afterprint',removePrint);
  $('#print').addEventListener('click',()=>window.print());



  const fileInput=$('#file'), drop=$('#drop'), working=$('#working'), pick=$('#pick'), problem=$('#problem');
  let busy=false;
  function setBusy(value) {
    busy=value;
    for(const b of document.querySelectorAll('.modes button,#batch button')) b.disabled=value;
    working.hidden=!value;
    pick.hidden=value;
    drop.classList.toggle('busy',value);
    drop.setAttribute('aria-busy',String(value));
    $('#again').disabled=value;
  }
  function error(text) {
    $('#problem-text').textContent=text;
    problem.hidden=false;
    if(report.hidden) $('.workbench').after(problem);
    else report.querySelector('.report-heading').after(problem);
    problem.scrollIntoView({block:'nearest',behavior:behavior()});
  }
  function requestFile() { if(!busy){fileInput.value='';fileInput.click();} }
  function stage(message) { $('#stage').textContent=message;notice.textContent=message; }
  async function receive(files) {
    if(busy||!files.length) return;
    if(teacher) return receiveMany(files);
    if(files.length!==1) return error('Выберите один документ DOCX за раз.');
    const file=files[0];
    problem.hidden=true;
    report.hidden=true;start.hidden=false;
    setBusy(true);
    stage('Читаем документ');$('.working-name').textContent=file.name;
    top(true);
    try {
      const doc=await window.WordFile.read(file,stage);
      stage('Сверяем с требованиями');
      renderReport(check.analyze(doc));
    } catch(e) {
      if(current) { start.hidden=true;report.hidden=false; }
      let message=e instanceof window.WordFile.DocumentError?e.message:window.WordFile.invalid;
      if(current) message+=' Ниже остался предыдущий отчёт.';
      error(message);
      notice.textContent='Файл не проверен.';
    } finally {
      fileInput.value='';
      $('.working-name').textContent='';
      setBusy(false);
    }
  }
  function reset() {
    current=null; fileInput.value=''; problem.hidden=true;
    start.hidden=false; report.hidden=true;
    $('#score').textContent=''; $('#disclaimer').textContent='';
    results.replaceChildren();filters.replaceChildren();$('#doc-name').textContent='';$('#facts').replaceChildren();
    removePrint();notice.textContent='Проверка сброшена.';top(true);$('#choose').focus({preventScroll:true});
  }
  $('#dismiss').addEventListener('click',()=>{
    problem.hidden=true;(current?$('#again'):$('#choose')).focus({preventScroll:true});
  });
  $('#clear').addEventListener('click',reset);
  drop.addEventListener('click',requestFile);
  $('#again').addEventListener('click',requestFile);
  fileInput.addEventListener('change',()=>receive([...fileInput.files]));
  let dragDepth=0;
  let dropLabel=matchMedia('(pointer:coarse)').matches?'Загрузите документ':'Перетащите файл сюда';
  $('#drop-title').textContent=dropLabel;
  const formula='Балл за оформление — процент выполненных требований с округлением до целого, минимум 1. Все требования равны. Пункты «Сверить» исключены из расчёта. Звёздочка отмечает предварительный балл.';
  for(const p of document.querySelectorAll('.formula')) p.textContent=formula;
  const grade=r=>r.score==null?'Без балла':r.score+' / 100'+(total(r,'review')?' *':'');
  const batch=$('#batch'), grades=$('#grades');
  let teacher=false, entries=[], direction=0;
  const back=button('К списку работ',reset,'btn primary');
  const defaultHint=$('.intro p').textContent;
  function changeMode(on){
    teacher=on;
    fileInput.multiple=on;
    problem.hidden=true;
    $('#teacher').setAttribute('aria-pressed',String(on));
    $('#student').setAttribute('aria-pressed',String(!on));
    $('#heading').textContent=on?'Проверка работ класса':'Проверка пояснительной записки';
    $('.intro p').textContent=on?'Выберите несколько файлов DOCX, чтобы сравнить баллы и открыть отчёт по каждой работе':defaultHint;
    dropLabel=matchMedia('(pointer:coarse)').matches?(on?'Загрузите документы':'Загрузите документ'):(on?'Перетащите работы сюда':'Перетащите файл сюда');
    $('#drop-title').textContent=dropLabel;
    $('#drop-hint').textContent=on?'Документы Word (.docx) до 50 МБ каждый':'Документ Word (.docx) до 50 МБ';
    $('#choose').lastChild.textContent=on?'Выбрать работы':'Выбрать файл';
    batch.hidden=!on||!entries.length;
  }
  $('#teacher').onclick=()=>changeMode(true);
  $('#student').onclick=()=>changeMode(false);
  function ordered(){
    const rows=entries.slice();
    if(direction) rows.sort((a,b)=>a.r?.score==null?(b.r?.score==null?0:1):b.r?.score==null?-1:direction*(a.r.score-b.r.score));
    return rows;
  }
  function draw(){
    batch.hidden=!teacher||!entries.length;
    const valid=entries.filter(e=>e.r).length;
    $('#batch-status').textContent='Проверено работ — '+valid+' из '+entries.length+'.';
    grades.replaceChildren(...ordered().map(e=>{
      const tr=el('tr'), action=el('td'), name=el('td','',e.name);
      if(e.error) name.append(el('small','',e.error));
      if(e.r){
        const open=button('Открыть',()=>renderReport(e.r));
        open.setAttribute('aria-label','Открыть отчёт — '+e.name);
        action.append(open);
      }
      tr.append(name,el('td','',e.r?grade(e.r):'—'),action);
      return tr;
    }));
  }
  $('#sort').onclick=()=>{
    direction=direction===-1?1:-1;
    $('#sort').textContent=direction===-1?'По баллам ↑':'По баллам ↓';
    draw();
  };
  $('#erase').onclick=()=>{entries=[]; draw(); notice.textContent='Список очищен.';$('#choose').focus();};
  $('#csv').onclick=()=>{
    const lines=[['Работа','Баллы из 100','Выполнено','С ошибками','Сверить','Статус']];
    for(const {name,r,error} of ordered()) lines.push(r?[name,r.score,total(r,'ok'),total(r,'fix'),total(r,'review'),total(r,'review')?'Предварительно':'Проверено']:[name,'','','','',error]);
    const cell=v=>'"'+String(v??'').replace(/^([\s]*[=+@-])/u,"'$1").replaceAll('"','""')+'"';
    const csv=lines.map(line=>line.map(cell).join(';')).join('\r\n');
    const link=el('a');
    link.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));
    link.download='Баллы за оформление.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),20000);
  };
  async function receiveMany(files){
    if(current) reset();
    problem.hidden=true;
    setBusy(true);
    top(true);
    try{
      for(const [i,file] of files.entries()){
        stage('Проверяем работу '+(i+1)+' из '+files.length);
        $('.working-name').textContent=file.name;
        await new Promise(resolve=>setTimeout(resolve,16));
        try{
          const r=check.analyze(await WordFile.read(file));
          entries.push({name:file.name,r});
        }catch(err){
          entries.push({name:file.name,error:err instanceof WordFile.DocumentError?err.message:WordFile.invalid});
        }
      }
    }finally{
      fileInput.value='';$('.working-name').textContent='';
      draw();setBusy(false);
      notice.textContent=$('#batch-status').textContent;
      $('#batch-heading').tabIndex=-1;$('#batch-heading').focus({preventScroll:true});
    }
  }
  const isFiles=e=>Array.from(e.dataTransfer?.types || []).includes('Files');
  function endDrag(){
    drop.classList.remove('dragging');
    $('#drop-title').textContent=dropLabel;
    dragDepth=0;
  }
  document.addEventListener('dragenter',e=>{
    if(!isFiles(e)) return;
    e.preventDefault();
    if(busy || document.querySelector('dialog[open]')) return;
    dragDepth++;
    drop.classList.add('dragging');
    $('#drop-title').textContent='Отпустите файл для проверки';
  });
  document.addEventListener('dragover',e=>{
    if(!isFiles(e)) return;
    e.preventDefault();e.dataTransfer.dropEffect=busy||document.querySelector('dialog[open]')?'none':'copy';
  });
  document.addEventListener('dragleave',e=>{if(isFiles(e)&&--dragDepth<=0) endDrag();});
  document.addEventListener('dragend',endDrag);
  document.addEventListener('drop',e=>{
    if(!isFiles(e)) return;
    e.preventDefault();endDrag();
    if(!document.querySelector('dialog[open]')) receive([...e.dataTransfer.files]);
  });
})();
