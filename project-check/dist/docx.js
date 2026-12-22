/* Read only the XML parts we need. No file is extracted to disk or sent over the network. */
(() => {
  'use strict';

  const MiB = 1024 * 1024;
  const maxSize = 50 * MiB;
  const wordNs = ['http://schemas.openxmlformats.org/wordprocessingml/2006/main',
    'http://purl.oclc.org/ooxml/wordprocessingml/main'];
  const invalid = 'Не удалось прочитать документ. Откройте его в Word и сохраните новую копию в формате DOCX.';
  const protectedDoc = 'Файл защищён паролем или сохранён в старом формате. Сохраните в Word копию без пароля с расширением .docx.';
  const tooLarge = 'Слишком много данных для проверки в браузере. Попробуйте сохранить упрощённую копию в формате DOCX.';
  class DocumentError extends Error {}
  function requireThat(ok, reason = invalid) {
    if (!ok) throw new DocumentError(reason);
  }

  const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = (n & 1) ? (0xEDB88320 ^ (n >>> 1)) : (n >>> 1);
    return n;
  });
  function crc32(bytes) {
    let crc = -1;
    for (let i = 0; i < bytes.length; i++) crc = (crc >>> 8) ^ crcTable[(crc ^ bytes[i]) & 255];
    return (crc ^ -1) >>> 0;
  }

  async function inflate(bytes, expected) {
    let stream;
    try {
      stream = new DecompressionStream('deflate-raw');
    } catch {
      throw new DocumentError('Браузер не поддерживает распаковку DOCX. Откройте сайт в новой версии Chrome, Edge, Firefox или Safari.');
    }
    const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
    const out = new Uint8Array(expected);
    let pos = 0;
    try {
      while (true) {
        const {done, value} = await reader.read();
        if (done) break;
        requireThat(pos + value.byteLength <= expected, tooLarge);
        out.set(value, pos);
        pos += value.byteLength;
      }
    } finally {
      await reader.cancel().catch(() => {});
    }
    requireThat(pos === expected);
    return out;
  }

  // A DOCX is a ZIP package. Resolve offsets from its central directory, never from file names.
  function openPackage(buffer) {
    const data = new DataView(buffer);
    const u16 = offset => data.getUint16(offset, true);
    const u32 = offset => data.getUint32(offset, true);
    const slice = (offset, size) => new Uint8Array(buffer, offset, size);
    const utf8 = new TextDecoder();
    requireThat(buffer.byteLength >= 22);
    requireThat(u32(0) !== 0xe011cfd0, protectedDoc);
    requireThat(u32(0) === 0x04034b50);
    let end = data.byteLength - 22;
    const bound = Math.max(0, end - 65535);
    while (end >= bound && (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== data.byteLength)) end--;
    requireThat(end >= bound && u16(end+4) === 0 && u16(end+6) === 0);
    const count = u16(end+10);
    requireThat(count < 12000, tooLarge);
    let cur = u32(end+16);
    requireThat(cur + u32(end+12) <= end);
    const files = new Map();
    for (let i = 0; i < count; i++) {
      requireThat(cur + 46 <= end && u32(cur) === 0x02014b50);
      const n = u16(cur+28);
      const name = utf8.decode(slice(cur+46,n)).replaceAll('\\','/');
      requireThat(!(u16(cur+8) & 1), protectedDoc);
      requireThat(!files.has(name));
      files.set(name, {
        method: u16(cur+10), checksum: u32(cur+16), compressed: u32(cur+20),
        length: u32(cur+24), offset: u32(cur+42)
      });
      cur += 46 + n + u16(cur+30) + u16(cur+32);
    }
    requireThat(files.has('word/document.xml') && files.has('[Content_Types].xml'),
      'В этом файле нет документа Word. Выберите пояснительную записку в формате DOCX.');
    requireThat(!files.has('word/vbaProject.bin'), 'Сохраните копию документа без макросов в формате DOCX.');
    let budget = 36 * MiB;
    const cache = new Map();
    async function parse(name) {
      const entry = files.get(name);
      if (!entry) return null;
      const {method, length, offset, compressed, checksum} = entry;
      budget -= length;
      requireThat(length <= 20*MiB && budget >= 0, tooLarge);
      requireThat(offset + 30 <= end && u32(offset) === 0x04034b50 && u16(offset+8) === method);
      requireThat(method === 0 || method === 8);
      const start = offset + 30 + u16(offset+26) + u16(offset+28);
      requireThat(start + compressed <= end);
      const packed = slice(start,compressed);
      const bytes = method === 8 ? await inflate(packed,length) : packed;
      requireThat(bytes.length === length && crc32(bytes) === checksum);
      const enc = bytes[0] === 255 && bytes[1] === 254 ? 'utf-16le'
        : bytes[0] === 254 && bytes[1] === 255 ? 'utf-16be' : 'utf-8';
      const xml = new TextDecoder(enc, {fatal:true}).decode(bytes);
      requireThat(!/<!DOCTYPE|<!ENTITY/i.test(xml));
      const root = new DOMParser().parseFromString(xml,'application/xml').documentElement;
      requireThat(root && root.localName !== 'parsererror' && !root.getElementsByTagName('parsererror').length);
      return root;
    }
    return function part(name) {
      if (!cache.has(name)) cache.set(name, parse(name));
      return cache.get(name);
    };
  }

  const isWord = el => el && wordNs.includes(el.namespaceURI);
  const items = (el, tag) => el ? Array.from(el.children).filter(e => isWord(e) && e.localName === tag) : [];
  function one(el, tag) {
    if (el) for (let e = el.firstElementChild; e; e=e.nextElementSibling) {
      if (e.localName === tag && isWord(e)) return e;
    }
    return null;
  }
  const all = (el, tag) => el ? Array.from(el.getElementsByTagNameNS('*',tag)).filter(isWord) : [];
  const any = (el, tag) => el?.getElementsByTagNameNS('*',tag)[0];
  function attr(el,key='val') {
    if (!el) return null;
    return el.getAttributeNS(el.namespaceURI,key) ?? el.getAttribute('w:'+key) ?? el.getAttribute(key);
  }
  const val = (el,key) => attr(one(el,key));
  const isOn = value => !['false','off','0','none'].includes(value);
  const flag = (el,key) => Boolean(one(el,key)) && isOn(val(el,key));
  const defined = x => x != null && x !== '';
  const truth = s => defined(s) && isOn(s);
  const normal = text => text.replace(/[\s\u00a0\u200b]+/gu,' ').trim();
  const int = str => defined(str) && Number.isFinite(Number(str)) ? Number(str) : null;
  function twips(str) {
    if (!defined(str)) return null;
    const match = /^(-?[\d.]+)(mm|cm|pt|in|pc)$/i.exec(str);
    if (!match) return int(str);
    return Math.round(Number(match[1]) * ({mm:1440/25.4,cm:1440/2.54,pt:20,in:1440,pc:240})[match[2].toLowerCase()]);
  }

  // Word formatting cascades from document defaults through named styles to direct formatting.
  function makeStyles(styles,theme,numbering) {
    const byId = new Map();
    const defaults = {};
    const memo = new Map();
    for (const style of items(styles,'style')) {
      const id = attr(style,'styleId');
      byId.set(id,style);
      if (truth(attr(style,'default'))) defaults[attr(style,'type')] = id;
    }
    const themes = {};
    for (const k of ['major','minor']) {
      const family = any(theme,k+'Font');
      const latin = any(family,'latin')?.getAttribute('typeface');
      const cyr = Array.from(family?.getElementsByTagNameNS('*','font') || []).find(e => e.getAttribute('script')==='Cyrl');
      themes[k] = {latin, cyr:cyr?.getAttribute('typeface') || latin};
    }
    function runProps(rPr) {
      if (!rPr) return {};
      const out = {};
      const fonts = one(rPr,'rFonts');
      for (const [key,slot] of [['ascii','latin'],['hAnsi','cyr']]) {
        const themeName = attr(fonts,key+'Theme');
        const direct = attr(fonts,key);
        if (themeName) out[slot] = themes[themeName.startsWith('major')?'major':'minor'][slot] || direct || null;
        else if (direct) out[slot]=direct;
      }
      if (fonts && out.latin && !('cyr' in out)) out.cyr = out.latin;
      if (fonts && out.cyr && !('latin' in out)) out.latin = out.cyr;
      const size=val(rPr,'sz');
      if (defined(size)) out.size = /pt$/i.test(size) ? parseFloat(size) : Number(size)/2;
      for (const k of ['b','i','vanish','webHidden','strike']) if (one(rPr,k)) out[k] = flag(rPr,k);
      const color = val(rPr,'color');
      if (color) out.color = color.toLowerCase();
      return out;
    }
    function paraProps(pPr) {
      if (!pPr) return {};
      const out={};
      const s=one(pPr,'spacing'), ind=one(pPr,'ind');
      for (const k of ['line','before','after','beforeLines','afterLines']) {
        if (defined(attr(s,k))) {
          out[k]=twips(attr(s,k));
          if (k==='before'||k==='after') out[k+'Lines']=0;
        }
      }
      for (const k of ['beforeAutospacing','afterAutospacing']) if (defined(attr(s,k))) out[k]=truth(attr(s,k));
      if (attr(s,'lineRule')) out.lineRule=attr(s,'lineRule');
      if (defined(attr(ind,'firstLine')) || defined(attr(ind,'hanging'))) {
        out.first = defined(attr(ind,'hanging')) ? -twips(attr(ind,'hanging')) : twips(attr(ind,'firstLine'));
        out.firstChars=0;
      }
      if (defined(attr(ind,'firstLineChars')) || defined(attr(ind,'hangingChars')))
        out.firstChars = int(attr(ind,'firstLineChars')) || -int(attr(ind,'hangingChars'));
      if (defined(attr(ind,'left') ?? attr(ind,'start'))) out.left=twips(attr(ind,'left') ?? attr(ind,'start'));
      if (defined(attr(ind,'right') ?? attr(ind,'end'))) out.right=twips(attr(ind,'right') ?? attr(ind,'end'));
      if (val(pPr,'jc')) out.align=val(pPr,'jc');
      if (one(pPr,'pageBreakBefore')) out.pageBefore=flag(pPr,'pageBreakBefore');
      if (one(pPr,'outlineLvl')) out.outline=int(val(pPr,'outlineLvl'));
      const num=one(pPr,'numPr');
      if (val(num,'numId')!=null) out.num=val(num,'numId');
      if (val(num,'ilvl')!=null) out.level=val(num,'ilvl');
      if (items(one(pPr,'tabs'),'tab').some(tab=>attr(tab)==='center')) out.centerTab=true;
      return out;
    }
    function style(id,depth=0) {
      if (!id || !byId.has(id) || depth>32) return {p:{},r:{}};
      if (memo.has(id)) return memo.get(id);
      const node=byId.get(id);
      const base=style(val(node,'basedOn'),depth+1);
      const props={p:{...base.p,...paraProps(one(node,'pPr'))},r:{...base.r,...runProps(one(node,'rPr'))},name:val(node,'name')||id};
      memo.set(id,props);
      return props;
    }
    const base = one(styles,'docDefaults');
    const baseP = {line:240,lineRule:'auto',before:0,after:0,first:0,left:0,right:0,align:'left',...paraProps(one(one(base,'pPrDefault'),'pPr'))};
    const baseR = {b:false,i:false,...runProps(one(one(base,'rPrDefault'),'rPr'))};
    const lists = new Map();
    const abstractNums = new Map(items(numbering,'abstractNum').map(n=>[attr(n,'abstractNumId'),n]));
    for (const num of items(numbering,'num')) {
      const model=abstractNums.get(val(num,'abstractNumId'));
      for (const lv of items(model,'lvl')) {
        const key=attr(num,'numId')+':'+attr(lv,'ilvl');
        lists.set(key,{...paraProps(one(lv,'pPr')),numType:val(lv,'numFmt')});
      }
    }
    function paragraph(el,tableStyle) {
      const direct=one(el,'pPr');
      const id=val(direct,'pStyle') || defaults.paragraph;
      const inherited=style(id);
      const ts=style(tableStyle);
      const pp=paraProps(direct);
      const num=pp.num ?? inherited.p.num;
      const list=lists.get(num+':'+(pp.level??inherited.p.level??0));
      const fmt={...baseP,...ts.p,...inherited.p,...list,...pp};
      const listName=/^(list paragraph|абзац списка|список)(\s|$)/i.test(inherited.name || '');
      const listed=Boolean(num && num!=='0' && list?.numType!=='none') || listName;
      return {fmt,listed,style:inherited.name||id||'',base:{...baseR,...ts.r,...inherited.r}};
    }
    function run(el,base) {
      const rp=one(el,'rPr');
      const id=val(rp,'rStyle') || defaults.character;
      return {...base,...style(id).r,...runProps(rp)};
    }
    return {paragraph,run,byId};
  }

  // Visit the visible story only, skipping removed revisions and duplicate compatibility fallbacks.
  function walk(el,callback,depth=0) {
    if (depth>90) throw new DocumentError(tooLarge);
    for (let c=el.firstElementChild;c;c=c.nextElementSibling) {
      if (['del','moveFrom','pPr','rPr','sdtPr','tblPr','tcPr','txbxContent','instrText'].includes(c.localName)) continue;
      if (c.localName==='AlternateContent') {
        const preferred = c.firstElementChild;
        if (preferred) walk(preferred,callback,depth+1);
        continue;
      }
      if (callback(c)!==false) walk(c,callback,depth+1);
    }
  }

  function reader(styles) {
    let count=0;
    function paragraph(el,tableStyle) {
      requireThat(++count<=35000,tooLarge);
      const {fmt,base,listed,style}=styles.paragraph(el,tableStyle);
      const runs=[];
      let raw='', visual=false, breakAtStart=0, renderAtStart=0, hard=0, renders=0, tail=0, renderTail=0;
      walk(el, r=>{
        if (!isWord(r) || r.localName!=='r') return true;
        const properties=styles.run(r,base);
        if (properties.vanish || properties.webHidden) return false;
        let text='';
        for (let e=r.firstElementChild;e;e=e.nextElementSibling) {
          switch(e.localName) {
            case 't': text+=e.textContent; break;
            case 'tab': case 'ptab': text+='\t';break;
            case 'noBreakHyphen': text+='‑'; break;
            case 'lastRenderedPageBreak':
              if (!raw.trim() && !text.trim() && !visual) renderAtStart++;
              renders++;renderTail++;break;
            case 'br':
              if (attr(e,'type')==='page') {
                if (!raw.trim() && !text.trim() && !visual) breakAtStart++;
                hard++;tail++;
              } else text+='\n';
              break;
            case 'cr':text+='\n';break;
            case 'drawing': case 'pict': case 'object': case 'sym': case 'fldChar':case 'footnoteReference':
              visual=true;tail=0;renderTail=0;break;
          }
          if (e.localName==='t' && e.textContent.trim()) {tail=0;renderTail=0;}
        }
        if (text.trim()) runs.push({text,...properties});
        raw+=text;
        return false;
      });
      if (any(el,'oMath') || any(el,'fldSimple')) visual=true;
      const instr=all(el,'instrText').map(e=>e.textContent).join('')+' '+all(el,'fldSimple').map(e=>attr(e,'instr')).join(' ');
      const text=normal(raw);
      const toc=!/^(?:содержание|оглавление)[.:\s]*$/iu.test(text) &&
        (/^(toc|оглавление|содержание)\s*\d+/i.test(style) || /\b(?:TOC|PAGEREF)\b/i.test(instr)
        || /(?:\t|\.{2,}|…+|·{2,})\s*\d+\s*$/u.test(raw));
      return {kind:'paragraph',text,raw,fmt,runs,listed,style,toc,instr,visual,breakAtStart,renderAtStart,hard,renders,tail,renderTail,
        sect:one(one(el,'pPr'),'sectPr'),empty:!text && !visual && !hard && !fmt.pageBefore && !any(el,'sectPr')};
    }
    function table(el) {
      const props=one(el,'tblPr');
      const styleId=val(props,'tblStyle');
      const ts=styles.byId.get(styleId);
      const tblPr=one(ts,'tblPr');
      const grid=items(one(el,'tblGrid'),'gridCol').map(c=>twips(attr(c,'w')));
      const columns=items(el,'tr')[0];
      const rows=items(el,'tr').map(tr=>{
        const height=twips(val(one(tr,'trPr'),'trHeight'));
        const cells=items(tr,'tc').map(tc=>{
          const p=one(tc,'tcPr'), b=one(p,'tcBorders');
          const paras=[];
          walk(tc,n=>{
            if (n.localName==='p' && isWord(n)) {paras.push(paragraph(n,styleId)); return false;}
            if (n.localName==='tbl') return false;
          });
          const borders=['top','bottom','left','right'].map(side=>{
            const key=side==='left'?'start':side==='right'?'end':side;
            const edge=one(b,side)||one(b,key)||one(one(props,'tblBorders'),side)||one(one(tblPr,'tblBorders'),side);
            return edge ? {type:attr(edge),size:int(attr(edge,'sz')),color:attr(edge,'color')} : null;
          });
          return {text:normal(paras.map(p=>p.text).join(' ')),paras,borders,span:int(val(p,'gridSpan'))||1,
            merged:Boolean(one(p,'vMerge') || one(p,'hMerge')),
            vertical:val(p,'vAlign'),shading:attr(one(p,'shd'),'fill')};
        });
        return {cells,height};
      });
      if (!grid.length) for (const c of items(columns,'tc')) grid.push(twips(attr(one(one(c,'tcPr'),'tcW'),'w')));
      return {kind:'table',grid,rows,paras:rows.flatMap(r=>r.cells.flatMap(c=>c.paras)),
        text:rows.map(r=>r.cells.map(c=>c.text).join(' ')).join(' ').trim(),
        width:attr(one(props,'tblW'),'type')==='dxa'?twips(attr(one(props,'tblW'),'w')):null};
    }
    return {paragraph,table};
  }


  function makeSections(body,blocks) {
    const sections=[];
    let start=0;
    function section(node,last) {
      const margins=one(node,'pgMar'), size=one(node,'pgSz');
      const sec={start,last,number:sections.length+1, mode:val(node,'type') || 'nextPage',differentFirst:flag(node,'titlePg'),
        margins:{},width:twips(attr(size,'w')),height:twips(attr(size,'h')),references:{}};
      for (const key of ['left','right','top','bottom','gutter']) sec.margins[key]=twips(attr(margins,key));
      for (const area of ['footer','header']) {
        const refs={...sections.at(-1)?.references[area]};
        for (const r of items(node,area+'Reference')) {
          refs[attr(r,'type')||'default']=r.getAttribute('r:id')||Array.from(r.attributes).find(a=>a.localName==='id')?.value;
        }
        sec.references[area]=refs;
      }
      sections.push(sec);
      for (let i=start;i<=last;i++) blocks[i].section=sec.number;
      start=last+1;
    }
    blocks.forEach((b,i)=>{if (b.sect) section(b.sect,i);});
    const final=one(body,'sectPr');
    if (start<blocks.length || !sections.length || final) section(final,blocks.length-1);
    return sections;
  }

  function pagination(blocks,sections,metadata) {
    // Rendered boundaries are optional caches. Explicit breaks give only a lower bound on length.
    let hardCount=1, renderCount=1, page=1, carry=0, renderedCarry=0, hasContent=false;
    let currentSection,paragraphs=0;
    for (let i=0;i<blocks.length;i++) {
      const b=blocks[i],isP=b.kind==='paragraph';
      const next=sections[b.section-1];
      const sectionBreak=currentSection && next!==currentSection && ['nextPage','evenPage','oddPage'].includes(next.mode);
      currentSection=next;
      b.index=i;
      if (isP) b.number=++paragraphs;
      const lead=isP?b.breakAtStart:0;
      const rendered=isP?b.renderAtStart:0;
      const isReal=!isP||Boolean(b.text||b.visual);
      const before=Boolean(b.fmt?.pageBefore || sectionBreak);
      const added=(before && hasContent && !carry && !lead)?1:0;
      b.hardStart=Boolean(before || lead || carry);
      b.renderedStart=Boolean(rendered || renderedCarry);
      const amount=added+lead;
      hardCount+=amount;
      renderCount+=rendered;
      page+=Math.max(amount,rendered && carry&&!lead?0:rendered);
      b.location=page;
      if (isReal) {
        carry=0;renderedCarry=0;hasContent=true;
      } else {
        carry+=amount;
        renderedCarry+=rendered;
      }
      const after=isP?b.hard-lead:0;
      const afterRendered=isP?b.renders-rendered:b.paras.reduce((n,p)=>n+p.renders,0);
      if (isReal && isP) {carry=b.tail;renderedCarry=b.renderTail;}
      hardCount+=after;
      renderCount+=afterRendered;
      page+=Math.max(after,afterRendered);
      b.lastLocation=page;
      delete b.sect;
    }
    const saved=int(any(metadata,'Pages')?.textContent);
    const minPages=Math.max(1,hardCount,renderCount);
    const validSaved=saved>0 && saved<=100000 && saved>=minPages;
    const exactLocations=page===saved && page>1;
    return {saved,verified:validSaved,minimum:minPages,pages:validSaved?saved:minPages,renderCount,hardCount,exactLocations};
  }

  function relativeWordPath(target) {
    if (!target || /^[a-z]+:|\\|\.\./i.test(target)) return null;
    const path=target.startsWith('/') ? target.slice(1) : 'word/'+target.replace(/^\.\//,'');
    return path.startsWith('word/') && path.endsWith('.xml') ? path : null;
  }

  async function pageFields(part, rels, read, sections) {
    const refs = new Map();
    const needed=new Set();
    for (const sec of sections) for (const area of Object.values(sec.references)) {
      for (const id of Object.values(area)) if (id) needed.add(id);
    }
    for (const rel of Array.from(rels?.children || [])) {
      const id=rel.getAttribute('Id');
      if (!needed.has(id) || rel.getAttribute('TargetMode')==='External') continue;
      const name=relativeWordPath(rel.getAttribute('Target'));
      if (!name) continue;
      const xml=await part(name);
      if (!xml) continue;
      const paragraphs=all(xml,'p').map(p=>read.paragraph(p));
      const fields=paragraphs.filter(p=>/(?:^|\s)PAGE(?=\s|\\|$)/i.test(p.instr));
      refs.set(id,{hasPage:fields.length>0,manualNumber:paragraphs.some(p=>/^[—–-]?\s*\d+\s*[—–-]?$/.test(p.text)),
        centered:fields.length>0 && fields.every(p=>p.fmt.align==='center'||(p.fmt.centerTab && p.raw.includes('\t'))),
        uncertain:paragraphs.some(p=>/\bIF\b/i.test(p.instr) && /\bPAGE\b/i.test(p.instr))});
    }
    return refs;
  }

  async function read(file,progress=()=>{}) {
    requireThat(/\.docx$/i.test(file.name),'Поддерживаются только файлы .docx. Сохраните документ в Word в формате DOCX и попробуйте снова.');
    requireThat(file.size<=maxSize,'Файл больше 50 МБ. Сожмите рисунки в Word и загрузите документ ещё раз.');
    requireThat(file.size>0,'Файл пуст. Выберите сохранённую пояснительную записку в формате DOCX.');
    const part=openPackage(await file.arrayBuffer());
    const [doc,styles,numbering,theme,settings,metadata,rels]=await Promise.all([
      'word/document.xml','word/styles.xml','word/numbering.xml','word/theme/theme1.xml',
      'word/settings.xml','docProps/app.xml','word/_rels/document.xml.rels'
    ].map(part));
    const body=one(doc,'body');
    requireThat(body && doc.localName==='document' && isWord(doc));
    progress('Проверяем оформление абзацев');
    const library=makeStyles(styles,theme,numbering);
    const read=reader(library);
    const blocks=[];
    walk(body,el=>{
      if (!isWord(el)) return;
      if (el.localName==='p') {blocks.push(read.paragraph(el));return false;}
      if (el.localName==='tbl') {blocks.push(read.table(el));return false;}
    });
    requireThat(blocks.some(b=>b.text),'В документе не найден текст. Выберите DOCX с редактируемым текстом. Сканы страниц проверить не получится.');
    const sections=makeSections(body,blocks);
    const pages=pagination(blocks,sections,metadata);
    const fields=await pageFields(part,rels,read,sections);
    return {name:file.name,bytes:file.size,blocks,sections,fields,pages,evenOdd:flag(settings,'evenAndOddHeaders'),
      mirror:flag(settings,'mirrorMargins'),hasRevisions:Boolean(any(body,'ins')||any(body,'del')),
      words:int(any(metadata,'Words')?.textContent) || blocks.reduce((total,b)=>total+(b.text?b.text.split(/\s+/u).length:0),0)};
  }

  window.WordFile=Object.freeze({read,DocumentError,invalid,maxSize});
})();
