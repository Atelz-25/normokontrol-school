/* School checklist. The first two pages have their own layout contract. */
(() => {
  'use strict';

  const names = ['Паспорт проекта','Содержание','Введение','Основная часть','Теоретическая часть',
    'Практическая часть','Заключительная часть','Литература','Приложения'];
  const rows = [
    'Тема проекта','Учебный предмет','Вид проекта','Актуальность','Цель проекта','Задачи проекта',
    'Сроки реализации проекта','Оборудование и ресурсы, необходимые для реализации проекта',
    'Аннотация проекта','Ожидаемые результаты','Смета проекта (при необходимости)'
  ];
  const rowHeights = [1155,835,909,1508,820,2532,754,1245,1518,782,1226];
  const checks = [
    ['margins','Поля страницы','Слева 30 мм, справа 10 мм, сверху и снизу по 20 мм на всех страницах.',
      'Откройте «Макет» → «Поля» → «Настраиваемые поля». Введите 3 см слева, 1 см справа и по 2 см сверху и снизу. Примените ко всему документу.'],
    ['title','Титульный лист','Название школы, тема, автор и класс, руководитель, допуск к защите, город и год. Расположение и шрифты по образцу.',
      'Откройте образец титульного листа. Скопируйте первую страницу с исходным форматированием и замените поля в квадратных скобках своими данными.'],
    ['passport','Паспорт проекта','Заголовок по центру и таблица из 11 строк и 2 столбцов. Названия полей слева полужирные, значения справа обычные.',
      'Скопируйте вторую страницу шаблона с исходным форматированием. Сохраните порядок строк, ширину столбцов и нумерацию задач. Заполните правый столбец.'],
    ['font','Шрифт и размер','Times New Roman, 12 пт. На титульном листе название проекта и тема набраны полужирным шрифтом 14 пт.',
      'Выделите указанные фрагменты. На вкладке «Главная» задайте Times New Roman и размер 12 пт. Для повторяющихся ошибок измените соответствующий стиль.'],
    ['spacing','Межстрочный интервал','Межстрочный интервал 1,5. Перед абзацем и после него 0 пт.',
      'На вкладке «Главная» откройте окно «Абзац». Для полей «Перед» и «После» введите 0 пт, для межстрочного интервала выберите «1,5 строки».'],
    ['indent','Красная строка','Отступ первой строки 1,1 см. Пробелы и табуляция в начале абзаца не нужны.',
      'Уберите пробелы и табуляцию в начале строки. Откройте «Абзац» → «Первая строка», выберите «Отступ» и введите 1,1 см.'],
    ['align','Выравнивание','Основной текст выровнен по ширине.',
      'Выделите абзацы основного текста и нажмите Ctrl+J или выберите «По ширине» на вкладке «Главная».'],
    ['empty','Пустые строки','Расстояние между блоками создают интервалами и разрывами страниц. Пустые абзацы не нужны.',
      'Включите непечатаемые знаки сочетанием Ctrl+Shift+8. Удалите лишние знаки абзаца. Для перехода на новую страницу используйте Ctrl+Enter.'],
    ['order','Порядок разделов','Все обязательные части идут в порядке из памятки. Приложения добавляют при необходимости.',
      'Сверьте заголовки в тексте с порядком в требованиях. Поместите каждый заголовок в отдельный абзац и обновите содержание.'],
    ['starts','Начало разделов','Каждая часть начинается с новой страницы.',
      'Поставьте курсор перед заголовком и нажмите Ctrl+Enter. Можно также включить «С новой страницы» в параметрах абзаца.'],
    ['numbers','Номера страниц','Номера внизу по центру. На титульном листе номера нет.',
      'В меню «Вставка» выберите «Номер страницы» → «Внизу страницы» и вариант по центру. Включите «Особый колонтитул для первой страницы» и уберите номер с титульного листа.'],
    ['length','Объём работы','Минимум 11 страниц во всём документе. Ориентир из памятки — 17 страниц текста.',
      'Сверьте число страниц в Word после обновления содержания. При необходимости дополните описание работы, методов и результатов. Сохраните DOCX и проверьте снова.'],
    ['sources','Количество источников','В разделе «Литература» не менее 5 источников.',
      'Добавьте использованные источники. Начинайте каждую запись с отдельного абзаца или нового пункта нумерованного списка.'],
    ['sorting','Порядок источников','Список литературы упорядочен по алфавиту.',
      'Расположите источники по фамилиям авторов или названиям. Сначала идут записи на кириллице, затем на латинице. Номера списка при сравнении пропускаются.'],
    ['filename','Имя файла','Используйте фамилию, запятую, инициал с точкой и слова «Пояснительная записка».',
      'Переименуйте файл по образцу «Иванов, И. Пояснительная записка.docx». Сохраните пробелы, точку после инициала и расширение .docx.']
  ];

  const clean = s => String(s||'').replace(/\s+/gu,' ').trim();
  const key = s => clean(s).toLocaleLowerCase('ru').replace(/ё/g,'е').replace(/[.:\s]+$/u,'');
  const quoted = s => '«'+s+'»';
  const numeral = (n,places=2) => Number(n.toFixed(places)).toLocaleString('ru-RU');
  const mm = t => t*25.4/1440;
  const mmText = t => numeral(mm(t),1)+' мм';
  const near = (a,b,eps=0.1) => a!=null && Math.abs(a-b)<=eps;
  const shorter = (str,n=110) => str.length>n ? str.slice(0,n-1).trimEnd()+'…' : str;
  const present = b => b.kind==='paragraph' && Boolean(b.text);
  const placeholder = s => /\[[^\]\n]+\]/.test(s);
  const unique = values => [...new Set(values)];
  function ending(n,one,few,many) {
    const end=n%10;
    return n%100>=11 && n%100<=14?many:end===1?one:end>=2 && end<=4?few:many;
  }
  const issueCount = n => n+' '+ending(n,'замечание','замечания','замечаний');
  const sectionTitle = s => key(s).replace(/^(?:(?:глава|раздел|часть)\s+)?(?:[ivxlcdmі]+|\d+)(?:[.](?:[ivxlcdmі]+|\d+))*[.):\s\-–—]+/iu,'').trim();
  const patterns = [
    /^паспорт (?:индивидуального )?(?:итогового )?проекта$/,
    /^(?:содержание|оглавление)$/,
    /^введение$/,
    /^основная часть$/,
    /^(?:теоретическая часть|теоретический раздел|теория)(?:\s*[.:—–-]\s*.+)?$/,
    /^(?:практическая часть|практический раздел|практика)(?:\s*[.:—–-]\s*.+)?$/,
    /^(?:заключительная часть|заключение|выводы)$/,
    /^(?:литература|список (?:использованн(?:ых|ой) )?(?:литературы|источников|источников и литературы|литературы и источников)|библиографический список|использованная литература|источники)$/,
    /^приложени[ея](?:\s+(?:№\s*)?(?:\d+|[а-яa-z])(?:[.\s:–—-].*)?)?$/u
  ];

  function segment(doc) {
    const all=doc.blocks;
    const candidates=[];
    for (const p of all) {
      if (!present(p) || p.toc || p.text.length>180) continue;
      const title=sectionTitle(p.text);
      const id=patterns.findIndex(rx=>rx.test(title));
      if (id>=0) candidates.push({id,p});
    }
    // Manually typed contents may lack page numbers and Word's TOC style.
    const contents=candidates.find(c=>c.id===1);
    if (contents) {
      const tail=candidates.filter(c=>c.p.index>contents.p.index);
      const lastIndex = new Map(tail.map(c=>[c.id,c.p.index]));
      let previous=contents.p.index;
      for (const c of tail) {
        const between=all.slice(previous+1,c.p.index);
        if (c.id===1 || c.p.hardStart || c.p.renderedStart || between.some(b=>b.text && !b.toc) ||
           (c.id!==0 && c.p.index===lastIndex.get(c.id))) break;
        c.p.toc=true;
        previous=c.p.index;
      }
    }
    const ordered=candidates.filter(c=>!c.p.toc);
    const first=names.map((_,i)=>ordered.find(c=>c.id===i)?.p);
    const firstHeading=ordered[0]?.p.index ?? all.length;
    const passport=first[0];
    const probableTable=all.find(t=>t.kind==='table' && t.rows.filter(r=>rows.some(label=>key(r.cells[0]?.text)===key(label))).length>=3);
    const limit=ordered.find(c=>c.p.index>(passport?.index??-1) && c.id!==0)?.p.index??all.length;
    const table=passport ? all.find(t=>t.kind==='table' && t.index>passport.index && t.index<limit) : probableTable;
    const before=Math.min(firstHeading,probableTable?.index??all.length);
    const hasCover=all.slice(0,Math.min(100,before)).some(p=>present(p)&&/индивидуальный итоговый проект|автор проекта|руководитель проекта|общеобразовательн/i.test(p.text));
    const cover=hasCover ? all.slice(0,before) : [];
    let contentStart=Math.max(cover.length,(passport?.index??-1)+1,(table?.index??-1)+1);
    if (contents && contents.p.index>=contentStart && table) contentStart=contents.p.index;
    const body=all.slice(contentStart);
    let sectionId=-1;
    const sectionHeadings=new Map(ordered.map(c=>[c.p,c.id]));
    for(const b of all) {
      if(sectionHeadings.has(b)) {sectionId=sectionHeadings.get(b);b.heading=sectionId;}
      b.part=sectionId;
    }
    const head = p=> p.heading!=null || p.toc || (p.fmt.outline!=null&&p.fmt.outline<9)
      || /^(heading|заголовок)\s*\d+/i.test(p.style)
      || (/^(?:\d+(?:\.\d+)*\.?\s+|глава\s+\d+)/iu.test(p.text) && p.text.length<120 && !/[.;!?]$/.test(p.text))
      || (p.text.length<115 && p.runs.length && p.runs.every(r=>r.b) && !/[.;!?]$/.test(p.text));
    const text=body.filter(present);
    const prose=text.filter(p=>p.part!==1 && p.part!==7 && !p.listed && !head(p) && !/^(?:[-–—•●▪]\s+|\d+[.)]\s+|(?:рисунок|рис\.|таблица)\s*\d)/iu.test(p.text));
    return {ordered,first,cover,table,body,text,prose};
  }

  function fonts(run) {
    const values=[];
    if (/[А-Яа-яЁё]/u.test(run.text)) values.push(run.cyr);
    if (/[a-z0-9]/i.test(run.text) || !values.length) values.push(run.latin);
    return unique(values);
  }
  function checkRun(r,sz,bold) {
    return fonts(r).every(f=>key(f)==='times new roman') && r.size===sz && r.b===bold &&
      !r.i && !r.strike && (!r.color || ['auto','000000'].includes(r.color));
  }
  const oneLine = p => p.fmt.lineRule==='auto' && near(p.fmt.line,240,1);
  const hasSpace = p => p.fmt.before||p.fmt.after||p.fmt.beforeLines||p.fmt.afterLines||p.fmt.beforeAutospacing||p.fmt.afterAutospacing;
  const gapBefore = (arr,prev,p) => {
    if(!p||!prev) return 0;
    let gap=Math.max(prev.fmt.after||0,p.fmt.before||0);
    for(const b of arr) if (b.index>prev.index && b.index<p.index && b.empty) {
      gap+=(b.fmt.lineRule==='auto'?Math.round(b.fmt.line/240*276):b.fmt.line)+b.fmt.before+b.fmt.after;
    }
    return gap;
  };


  function checkSheet(c,sec) {
    if ((sec.width && !near(mm(sec.width),210,0.7)) || (sec.height && !near(mm(sec.height),297,0.7)))
      c.error('Формат листа','В образце используется лист A4 в книжной ориентации. Задайте размер 210 × 297 мм.');
    else if (!sec.width||!sec.height) c.review('Формат листа','В файле нет размера страницы. Сверьте формат A4 с образцом.');
  }

  function titlePage(out,s,doc) {
    const c=out('title');
    const visible=s.cover.filter(p=>p.text);
    if(!visible.length) return c.error('Начало документа','Титульный лист по образцу не найден.');
    checkSheet(c,doc.sections[0]);
    if(visible[0].index>0 || visible[0].fmt?.before>65 || visible[0].hardStart)
      c.error('Верх титульного листа','Уберите пустые строки, разрыв или дополнительный интервал перед названием школы.');
    const roles=[
      ['Название школы',/^государственное бюджетное общеобразовательное учреждение средняя общеобразовательная школа №\s*347 с углубленным изучением английского языка$/iu,12,true],
      ['Район',/^невского района санкт[-‑–]петербурга$/iu,12,true],
      ['Заголовок',/^индивидуальный итоговый проект по теме:$/iu,14,true],
      ['Тема',/^«.+»$/u,14,true],
      ['Автор и класс',/^автор проекта:\s*.+\s+класса?$/iu,12,false],
      ['Руководитель',/^руководитель проекта:$/iu,12,true],
      ['ФИО руководителя',/^.+$/u,12,false],
      ['Должность',/^.+$/u,12,false],
      ['Допуск к защите',/^работа допущена к защите$/iu,12,true],
      ['Строка даты',/^_{24,28}$/u,12,false],
      ['Подпись даты',/^\(дата\)$/iu,12,false],
      ['Строка подписи',/^_{60,64}$/u,12,false],
      ['Подпись зам. директора',/^\(фамилия, имя, отчество зам\. директора, курирующего данный класс\)$/iu,12,false],
      ['Город',/^санкт[-‑–]петербург$/iu,12,true],
      ['Год',/^(?:\d{4}|\[год\])$/iu,12,true]
    ];
    const gaps=[0,0,7,0,5,2,1,0,2,1,0,0,1,16,0];
    const format=[],incorrectGaps=[],wrongStyle=[],shifted=[];
    if(visible.length!==roles.length || visible.some(p=>p.kind!=='paragraph')) {
      c.error('Титульный лист','В образце 15 непустых абзацев. Найдено блоков — '+visible.length+'. Проверьте, как разбиты строки.');
    }
    let last=-1;
    const resolved=[];
    for(const [i,[role,rx,size,bold]] of roles.entries()) {
      let index=visible.length===roles.length?i:visible.findIndex((v,j)=>j>last&&rx.test(v.text));
      if (i===6||i===7) index=last+1;
      const p=visible[index];
      if (!p || !rx.test(p.text)) {
        c.error(role,'Строка отсутствует или отличается от образца.',p?.text);
        if (p) last=index;
        continue;
      }
      last=index;
      resolved[i]=p;
      if (p.kind!=='paragraph') continue;
      if(p.fmt.align!=='center') format.push(role);
      if(!near(p.fmt.left-p.fmt.right,i===0?0:432,55) || p.fmt.first>55 || p.fmt.firstChars ||
         (i!==9 && /^[ \t\u00a0]{2,}/u.test(p.raw))) shifted.push(role);
      const matchingLine=(i===4? p.fmt.lineRule==='auto' && near(p.fmt.line,480,1) : oneLine(p));
      let ok=matchingLine && p.runs.length>0;
      if (i===4) {
        let pos=0;
        for (const run of p.runs) {
          const marker=p.raw.indexOf(':')+1;
          const offset=p.raw.indexOf(run.text,pos);
          const start=offset<0?pos:offset;
          pos=start+run.text.length;
          if (!checkRun(run,size,start<marker) || (start<marker && p.raw.slice(marker,pos).trim())) ok=false;
        }
      } else ok=ok && p.runs.every(r=>checkRun(r,size,bold));
      if(!ok) wrongStyle.push(role);
      const prev=resolved[i-1];
      if(prev?.fmt && !near(gapBefore(s.cover,prev,p),gaps[i]*276,65)) incorrectGaps.push(role);
    }
    if (format.length) c.error('Выравнивание','Поставьте по центру эти строки — '+format.join(', ')+'.');
    if (shifted.length) c.error('Отступы в строках','Положение текста по горизонтали отличается от образца. Проверьте строки «'+shifted.join('», «')+'».');
    if (wrongStyle.length) c.error('Оформление строк','Проверьте шрифт, размер, полужирное начертание и интервал в блоках «'+wrongStyle.join('», «')+'».');
    if (incorrectGaps.length) c.error('Расположение блоков','Расстояние перед строками отличается от образца — '+incorrectGaps.join(', ')+'.');
    if (visible.slice(1).some(p=>p.hardStart||p.renderedStart) || (s.first[0] && doc.pages.exactLocations && s.first[0].location!==2)) {
      c.error('Границы титульного листа','До паспорта должна быть ровно одна страница.');
    }
    if(visible.some(p=>placeholder(p.text))) c.review('Поля шаблона','Замените текст в квадратных скобках своими данными.');
    c.pass('Блоки, заголовок и подписи соответствуют образцу.');
  }

  function passportPage(out,s,doc) {
    const c=out('passport'), title=s.first[0], table=s.table;
    const expected='ПАСПОРТ ИНДИВИДУАЛЬНОГО ИТОГОВОГО ПРОЕКТА';
    if(!title) c.error('Вторая страница','Не найден заголовок '+quoted(expected)+'.');
    else {
      if(title.text!==expected) c.error('Заголовок','Укажите полное название прописными буквами — '+quoted(expected)+'.',title.text);
      if(title.fmt.align!=='center'||!oneLine(title)||!title.runs.every(r=>checkRun(r,12,true)))
        c.error('Заголовок','Нужен полужирный Times New Roman 12 пт по центру с одинарным интервалом.');
    }
    if(!table) return c.error('Паспорт проекта','Не найдена таблица под заголовком паспорта.');
    if(title) {
      const between=doc.blocks.slice(title.index+1,table.index);
      if(between.some(p=>p.text) || table.hardStart||table.renderedStart)
        c.error('Начало таблицы','Поместите таблицу сразу под заголовком на той же странице.');
      const gap=title.fmt.after+between.filter(b=>b.empty).reduce((sum,p)=>sum+276*p.fmt.line/240,0);
      if(!near(gap,289,60)) c.error('Отступ от заголовка','Между заголовком и таблицей оставьте интервал как в образце — около 14 пт.');
    }
    checkSheet(c,doc.sections[table.section-1]);
    if(table.rows.length!==11 || table.rows.some(r=>r.cells.length!==2||r.cells.some(c=>c.span!==1||c.merged)))
      c.error('Размер таблицы','Нужны 11 строк по 2 ячейки без объединений. В документе строк — '+table.rows.length+'.');
    const width=table.grid.reduce((n,v)=>n+v,0);
    if(table.grid.length===2 && width) {
      if(!near(table.grid[0]/width,3823/9918,0.01)) c.error('Ширина столбцов','На левый столбец должно приходиться около 38,5% ширины таблицы, на правый — 61,5%.');
      const sec=doc.sections[table.section-1];
      const available=sec.width-sec.margins.left-sec.margins.right;
      if (available>0 && (width>available+30 || width<available-330))
        c.error('Ширина таблицы','В таблице '+mmText(width)+'. Подгоните её под ширину текста внутри полей.');
    } else if(table.rows.length) c.review('Ширина столбцов','Проверьте пропорции столбцов по образцу.');
    const badSize=[],badBorder=[],badText=[],wrongCells=[],unfilled=[];
    let template=false;
    table.rows.slice(0,11).forEach(({height,cells},i)=>{
      const [label,data]=cells;
      if(!label||!data) return;
      const n=i+1;
      if(key(label.text)!==key(rows[i])) {
        c.error('Строка '+n,'Ожидалось '+quoted(rows[i])+'.',label.text||'Пустая ячейка');
      }
      if(!data.text && i!==10) unfilled.push(n);
      if(placeholder(data.text)) template=true;
      if(!near(height,rowHeights[i],35)) badSize.push(n);
      if(cells.some(cell=>cell.borders.some(b=>!b || b.type!=='single'|| !near(b.size,4,0) ||
          (b.color && !['auto','000000'].includes(b.color.toLowerCase()))))) badBorder.push(n);
      if(cells.some((cell,col)=>cell.paras.some(p=>p.text && (!oneLine(p) || hasSpace(p) ||
        !['left','start'].includes(p.fmt.align) || !p.runs.every(r=>checkRun(r,12,col===0)))))) badText.push(n);
      if(cells.some(cell=>(cell.vertical && cell.vertical!=='top') || (cell.shading && !['auto','ffffff'].includes(cell.shading.toLowerCase())))) wrongCells.push(n);
      if(i===5 && data.text && !data.paras.some(p=>p.listed || /^\d+[.)]/u.test(p.text)))
        c.error('Задачи проекта','Используйте нумерованный список в правой ячейке шестой строки.');
    });
    if (badSize.length) c.error('Высота строк','Минимальная высота отличается от образца в строках '+badSize.join(', ')+'.');
    if (badBorder.length) c.error('Границы таблицы','Нужны одинарные чёрные линии 0,5 пт. Проверьте строки '+badBorder.join(', ')+'.');
    if (badText.length) c.error('Текст таблицы','Нужен Times New Roman 12 пт, одинарный интервал и выравнивание слева. Полужирным выделяется только первый столбец. Проверьте строки '+badText.join(', ')+'.');
    if (wrongCells.length) c.error('Оформление ячеек','Уберите заливку и выровняйте текст по верхнему краю в строках '+wrongCells.join(', ')+'.');
    if (unfilled.length) c.error('Заполнение паспорта','Заполните правый столбец в строках '+unfilled.join(', ')+'.');
    if (template) c.review('Поля шаблона','В правом столбце остались подсказки в квадратных скобках. Замените их своими данными.');
    if (table.paras.some(p=>p.hard || p.renders)) c.review('Длина таблицы','Проверьте, целиком ли паспорт помещается на второй странице.');
    c.pass('Заголовок, порядок 11 строк и оформление таблицы соответствуют образцу.');
  }



  function textChecks(out,s,location) {
    const font=out('font'), spacing=out('spacing'), indent=out('indent'), align=out('align'), empty=out('empty');
    const prose=new Set(s.prose);
    const alignments={left:'по левому краю',start:'по левому краю',right:'по правому краю',end:'по правому краю',center:'по центру',distribute:'распределённое'};
    function examineFont(p,where) {
      const wrong=[],unknown=[];
      for (const r of p.runs) {
        const ff=fonts(r);
        const badFonts=ff.filter(f=>f && key(f)!=='times new roman');
        if(badFonts.length || (r.size!=null&&r.size!==12)) {
          const name=badFonts.length ? badFonts.join(' / ') : ff.filter(Boolean)[0];
          const pt=Number.isFinite(r.size)?numeral(r.size)+' пт':'';
          wrong.push({value:[name,pt].filter(Boolean).join(', '),sample:r.text});
        } else if (!r.size || ff.some(f=>!f)) unknown.push(r);
      }
      if(wrong.length) {
        const excerpt=wrong[0].sample.length>=6 ? wrong[0].sample : p.text;
        font.error(where,'В тексте встречается '+unique(wrong.map(x=>x.value)).join(' и ')+'. Нужен Times New Roman, 12 пт.',excerpt);
      } else if(unknown.length) font.review(where,'В файле не указан шрифт или размер части текста. Проверьте оформление в Word.',p.text);
    }
    for(const p of s.text) {
      const where=location(p),f=p.fmt;
      examineFont(p,where);
      const spaces=[];
      if(!near(f.line,360,1)||f.lineRule!=='auto') {
        const line=f.lineRule==='auto'?numeral(f.line/240): (f.lineRule==='exact'?'точно ':'не менее ')+numeral(f.line/20)+' пт';
        spaces.push('межстрочный интервал '+line);
      }
      for(const k of ['before','after']) {
        const measure=f[k+'Autospacing']?'авто':f[k+'Lines']?numeral(f[k+'Lines']/100)+' стр.':f[k]?numeral(f[k]/20)+' пт':'';
        if(measure) spaces.push((k==='before'?'перед абзацем ':'после абзаца ')+measure);
      }
      if(spaces.length) spacing.error(where,spaces.join(', ').replace(/^./u,ch=>ch.toUpperCase())+'.',p.text);
      if(!prose.has(p)) continue;
      const start=[];
      if(/^[ \t\u00a0\u2002-\u200b\u202f]/u.test(p.raw)) start.push('В начале строки есть пробелы или табуляция.');
      if(f.firstChars) start.push('Отступ задан в знаках. Задайте 1,1 см.');
      else if(!near(mm(f.first),11,0.15)) start.push('Отступ первой строки '+numeral(mm(f.first)/10)+' см вместо 1,1 см.');
      if (start.length) indent.error(where,start.join(' '),p.text);
      if(f.align!=='both') align.error(where,'Сейчас выравнивание '+(alignments[f.align]||'отличается от выравнивания по ширине')+'.',p.text);
    }
    let tableParas=0;
    for (let i=0;i<s.body.length;i++) {
      const p=s.body[i];
      if (p.kind==='table') {
        p.rows.forEach((r,j)=>r.cells.forEach((c,k)=>c.paras.filter(q=>q.text).forEach(q=>{
          tableParas++;examineFont(q,location(p)+' · строка '+(j+1)+', столбец '+(k+1));
        })));
        continue;
      }
      if (!p.empty) {
        if(/\n[ \t\u00a0]*\n/.test(p.raw)) empty.error(location(p),'Найдены повторяющиеся переносы строк внутри абзаца.',p.text);
        continue;
      }
      const prev=s.body[i-1];
      let last=i;
      while (s.body[last+1]?.empty) last++;
      const after=s.body[last+1];
      const count=last-i+1;
      // Word keeps one mandatory terminator after a table.
      if (count===1 && prev?.kind==='table') continue;
      const where=location(p)+(count>1?'–'+s.body[last].number:'');
      const desc=after?.text?'Перед фрагментом':prev?.text?'После фрагмента':'В документе';
      empty.error(where,desc+(count===1?' один пустой абзац.':' пустых абзацев — '+count+'.'),after?.text||prev?.text);
      i=last;
    }
    const cannot='Не удалось выделить основной текст. Проверьте разделы и заголовки.';
    for (const c of [indent,align]) if (!s.prose.length) c.review('Основной текст',cannot);
    if (!s.text.length) spacing.review('Текст',cannot);
    if (!s.text.length && !tableParas) font.review('Текст',cannot);
    if (!s.body.some(b=>b.text)) empty.review('Текст',cannot);
    font.pass('Шрифт и размер совпадают с памяткой.');
    spacing.pass('Интервал 1,5, без дополнительных отступов до и после абзаца.');
    indent.pass('Первая строка отступает на 1,1 см без пробелов и табуляции.');
    align.pass('Текст выровнен по ширине.');
    empty.pass('Лишних пустых абзацев не найдено.');
  }

  function structure(out,s,doc,location) {
    const order=out('order'), pages=out('starts');
    let highest=-1;
    const seen=new Set();
    for (const [id,name] of names.entries()) if (id!==8 && !s.first[id]) {
      order.error(name,'Заголовок не найден в тексте документа.');
    }
    for (const {p,id} of s.ordered) {
      if(seen.has(id) && id!==8) order.error(location(p),'Заголовок '+quoted(names[id])+' встречается повторно.',p.text);
      else if(id<highest) order.error(location(p),quoted(names[id])+' должно идти раньше раздела '+quoted(names[highest])+'.',p.text);
      if(!seen.has(id) && !p.hardStart) {
        if(!p.renderedStart && (p.index!==0 || id===0)) {
          pages.error(location(p),'Перед разделом '+quoted(names[id])+' не найден разрыв страницы или параметр «С новой страницы».',p.text);
        } else if(p.renderedStart && id!==0) {
          pages.review(location(p),'Word начал раздел на новой странице, но явного разрыва нет. После правок заголовок может сдвинуться.',p.text);
        }
      }
      seen.add(id);highest=Math.max(id,highest);
    }
    if(!s.ordered.length) pages.review('Структура документа','Сначала добавьте заголовки разделов.');
    else if (s.first.slice(0,8).some(p=>!p)) pages.review('Структура документа','Часть заголовков не найдена. Проверены только распознанные разделы.');
    order.pass(s.first[8]?'Все разделы расположены в нужном порядке.':'Обязательные разделы расположены в нужном порядке. Приложения необязательны.');
    pages.pass('Распознанные разделы начинаются с новой страницы.');
  }



  function pageChecks(out,doc) {
    const c=out('margins'), num=out('numbers'), len=out('length');
    const page=doc.pages;
    for (const sec of doc.sections) {
      const where=doc.sections.length===1?'Весь документ':'Раздел Word № '+sec.number;
      const missing=[],bad=[];
      for (const [k,label,value] of [['left','слева',30],['right','справа',10],['top','сверху',20],['bottom','снизу',20]]) {
        const n=sec.margins[k];
        if(n===null) missing.push(label);
        else if(!near(mm(n),value,0.15)) bad.push(label+' '+mmText(n)+' вместо '+value+' мм');
      }
      if(bad.length) c.error(where,'Поля '+bad.join(', ')+'.');
      if(missing.length) c.review(where,'В DOCX нет сведений о полях '+missing.join(', ')+'. Сверьте их в Word.');
      if(sec.margins.gutter) c.review(where,'Задан дополнительный отступ для переплёта. Проверьте фактическую ширину полей.');
      const variants=['default'];
      if(doc.evenOdd) variants.push('even');
      if(sec.differentFirst && sec.number>1) variants.push('first');
      const footer=t=>doc.fields.get(sec.references.footer[t]);
      const header=t=>doc.fields.get(sec.references.header[t]);
      if(sec.number===1) {
        const first=sec.differentFirst?'first':'default';
        const check=[footer(first),header(first)];
        if(check.some(f=>f?.uncertain)) num.review('Титульный лист','Нумерация задаётся условием. Убедитесь, что первый номер скрыт.');
        else if(check.some(f=>f?.hasPage||f?.manualNumber)) num.error('Титульный лист','На первой странице обнаружен номер. Скройте его.');
        else if([sec.references.footer[first],sec.references.header[first]].some(id=>id && !doc.fields.has(id)))
          num.review('Титульный лист','Не удалось прочитать колонтитул первой страницы.');
      }
      if (doc.sections.length>1 && sec.number===1 && sec.differentFirst &&
          doc.blocks[sec.last]?.lastLocation===1 && doc.blocks[sec.last+1]?.hardStart) continue;
      for (const v of variants) {
        const whereNum=where+(v==='even'?' · чётные страницы':v==='first'?' · первая страница раздела':doc.evenOdd?' · нечётные страницы':'');
        const f=footer(v),h=header(v);
        if (h?.hasPage || h?.manualNumber) num.error(whereNum,'Номер обнаружен в верхнем колонтитуле. Перенесите его вниз.');
        if (f?.uncertain) num.review(whereNum,'В нижнем колонтитуле есть условие. Проверьте нумерацию в Word.');
        else if (!f?.hasPage) {
          if(f?.manualNumber) num.error(whereNum,'Внизу найдено число, введённое вручную. Вставьте автоматический номер.');
          else if (sec.references.footer[v] && !f) num.review(whereNum,'Не удалось прочитать нижний колонтитул.');
          else num.error(whereNum,'Не найден автоматический номер в нижнем колонтитуле.');
        } else if (!f.centered) num.error(whereNum,'Номер страницы расположен внизу, но не по центру.');
      }
    }
    if(doc.mirror) c.review('Параметры страницы','Включены зеркальные поля. Проверьте левое и правое поля на чётных страницах.');
    c.pass('Слева 30 мм, справа 10 мм, сверху и снизу по 20 мм.');
    num.pass('Автоматический номер внизу по центру, на титульном листе скрыт.');
    if(page.verified && page.pages<11) len.error('По данным файла','В документе '+page.pages+' стр. До минимума не хватает '+(11-page.pages)+' стр.');
    else if(!page.verified && page.minimum<11) len.review('Объём документа','Сохранённое число страниц отсутствует или расходится с разрывами. Сверьте объём в Word. Нужно не меньше 11 страниц.');
    len.pass((page.verified?'По данным файла — ':'По разрывам — не менее ')+page.pages+' стр. Минимум 11 страниц выполнен.');
  }

  function literature(out,s,location) {
    const count=out('sources'),order=out('sorting');
    if(!s.first[7]) {
      count.error('Литература','Не найден раздел со списком источников.');
      order.review('Литература','Порядок можно проверить, когда в тексте есть список источников.');
      return 0;
    }
    const entries=[];
    const numeric=/^\s*(?:\[\s*\d+\s*\]|\(\s*\d+\s*\)|\d+[.)]\s*)\s*/u;
    const lines=s.text.filter(p=>p.part===7 && p.heading==null).flatMap(p=>p.raw.split(/\r?\n/u).map(t=>({p,line:clean(t)})))
      .filter(x=>x.line && !/^(?:литература|печатные издания|интернет[- ]ресурсы|книги|электронные ресурсы|статьи|сайты|интернет[- ]источники)$/u.test(key(x.line)));
    const numbered=lines.filter(x=>x.p.listed||numeric.test(x.line)).length;
    for (const {p,line} of lines) {
      if (numbered>=2 && !numeric.test(line) && !p.listed && /^(?:url\b|https?:|www\.|\(?дата обращения)/iu.test(line) && entries.length) continue;
      const stripped=line.replace(numeric,'').replace(/^[«“"'„\s\-•–—]+/gu,'').replace(/^https?:\/\/(?:www\.)?/i,'');
      if(stripped) entries.push({p,text:stripped});
    }
    if(entries.length<5) count.error('Литература','Найдено источников — '+entries.length+'. Нужно не менее 5.');
    count.pass('Источников в списке — '+entries.length+'. Требуемый минимум выполнен.');
    const compare=new Intl.Collator('ru',{sensitivity:'base',numeric:true,ignorePunctuation:true});
    if(entries.length<2) order.review('Литература','Для проверки порядка нужно хотя бы два источника.');
    for(let i=1;i<entries.length;i++) {
      const a=entries[i-1], b=entries[i];
      if(compare.compare(a.text,b.text)>0) {
        order.error(location(b.p),'Поставьте '+quoted(shorter(b.text,55))+' перед '+quoted(shorter(a.text,55))+'.',b.text);
      }
    }
    order.pass('Источники расположены по алфавиту.');
    return entries.length;
  }

  function analyze(doc) {
    const list=checks.map(([id,title,rule,advice])=>({id,title,rule,advice,status:'ok',summary:'',issues:[]}));
    const api=new Map(list.map(entry=>{
      function add(type,where,problem,fragment) {
        if(type==='fix' || entry.status==='ok') entry.status=type;
        entry.issues.push({type,where,problem,quote:fragment?shorter(clean(fragment)):''});
      }
      return [entry.id,{error:(...a)=>add('fix',...a),review:(...a)=>add('review',...a),pass:s=>{entry.summary=s;}}];
    }));
    const out=id=>api.get(id);
    const s=segment(doc);
    const location=p=>[p.part>=0?names[p.part]:'',doc.pages.exactLocations?'стр. '+p.location:'',
      p.kind==='table'?'таблица':'абз. '+p.number].filter(Boolean).join(' · ');
    pageChecks(out,doc);
    titlePage(out,s,doc);
    passportPage(out,s,doc);
    textChecks(out,s,location);
    structure(out,s,doc,location);
    const references=literature(out,s,location);
    const f=out('filename');
    const m=s.cover.find(p=>/^автор проекта:/i.test(p.text))?.text.match(/:\s*([А-ЯЁ][а-яё]+(?:-[А-ЯЁ][а-яё]+)*)\s+([А-ЯЁ])/u);
    const suggested=(m?m[1]+', '+m[2]:'Иванов, И')+'. Пояснительная записка.docx';
    const expected=/^[А-ЯЁ][а-яё]+(?:-[А-ЯЁ][а-яё]+)*, [А-ЯЁ]\. Пояснительная записка\.[dD][oO][cC][xX]$/u;
    if (!expected.test(doc.name.normalize('NFC'))) f.error('Имя документа',(m?'Подходящее имя по данным титульного листа — ':'Пример имени — ')+quoted(suggested)+'.',doc.name);
    f.pass('Имя файла соответствует образцу.');
    for(const entry of list) if(entry.issues.length) {
      const fixes=entry.issues.filter(i=>i.type==='fix').length;
      const reviews=entry.issues.length-fixes;
      entry.summary=entry.issues.length===1?entry.issues[0].problem:
        issueCount(entry.issues.length)+(reviews&&fixes?', из них для ручной проверки — '+reviews:'');
    }
    const graded=list.filter(c=>c.status!=='review');
    const score=graded.length?Math.max(1,Math.round(100*graded.filter(c=>c.status==='ok').length/graded.length)):null;
    return {score,checks:list, name:doc.name,suggestedName:m?suggested:null,size:doc.bytes,pages:doc.pages,words:doc.words,paragraphs:s.text.length,
      sources:references,parts:s.first.filter(Boolean).length,hasRevisions:doc.hasRevisions};
  }

  window.ProjectCheck=Object.freeze({analyze,checks,names,rows,ending,issueCount});
})();
