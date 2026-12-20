import { edges, type Layout } from '../engine/layout.ts';
import type { DocModel, Paragraph } from '../model/types.ts';
import { NS, wChild, wChildren, wAttr, isElement, descendants, type XmlElement } from '../xml.ts';
import { ensureChild, ensureFirst, removeAttr, setAttr } from './ooxml.ts';

function props(parent: XmlElement, name: string, attrs: Record<string, string | number>) {
  const node = ensureChild(parent, name);
  for (const [key, value] of Object.entries(attrs)) setAttr(node, key, String(value));
  return node;
}
function add(parent: XmlElement, tag: string) {
  const doc = parent.ownerDocument;
  if (!doc) throw new Error('Missing document');
  const child = doc.createElementNS(NS.w, 'w:' + tag);
  parent.appendChild(child);
  return child;
}
function plainParagraph(p: XmlElement, align: string, left = 0) {
  const pr = ensureFirst(p, 'pPr');
  const ind = props(pr, 'ind', { firstLine: 0, left, right: 0 });
  for (const k of [
    'start',
    'end',
    'firstLineChars',
    'hanging',
    'hangingChars',
    'leftChars',
    'rightChars',
  ])
    removeAttr(ind, k);
  props(pr, 'jc', { val: align });
  return pr;
}
function spacing(pr: XmlElement, before: number, line: number) {
  const sp = props(pr, 'spacing', { before, after: 0, line, lineRule: 'auto' });
  for (const k of ['beforeLines', 'afterLines', 'beforeAutospacing', 'afterAutospacing'])
    removeAttr(sp, k);
}
function passport(p: XmlElement, width: number) {
  let table = p.parentNode;
  while (table && isElement(table) && table.localName !== 'tbl') table = table.parentNode;
  if (!table || !isElement(table) || table.localName !== 'tbl') return false;
  const pr = ensureChild(table, 'tblPr');
  props(pr, 'tblW', { w: width, type: 'dxa' });
  props(pr, 'jc', { val: 'center' });
  props(pr, 'tblLayout', { type: 'fixed' });
  const borders = ensureChild(pr, 'tblBorders');
  for (const edge of edges)
    props(borders, edge, { val: 'single', sz: 4, space: 0, color: '000000' });
  const grid = ensureChild(table, 'tblGrid');
  const left = Math.round((width * 3550) / 9520);
  const widths = [left, width - left];
  const cols = wChildren(grid, 'gridCol');
  widths.forEach((w, i) => {
    setAttr(cols[i] ?? add(grid, 'gridCol'), 'w', String(w));
  });
  for (const row of wChildren(table, 'tr')) {
    wChildren(row, 'tc').forEach((cell, i) => {
      const cp = ensureChild(cell, 'tcPr');
      props(cp, 'tcW', { w: widths[i] ?? left, type: 'dxa' });
      const cellBorders = wChild(cp, 'tcBorders');
      if (cellBorders)
        for (const border of wChildren(cellBorders)) {
          if (edges.includes(border.localName ?? ''))
            props(cellBorders, border.localName ?? 'top', {
              val: 'single',
              sz: 4,
              space: 0,
              color: '000000',
            });
        }
      for (const para of wChildren(cell, 'p')) spacing(plainParagraph(para, 'left'), 0, 240);
    });
  }
  return true;
}

function key(text: string) {
  return text
    .replace(/^\s*[IVX\d]+(?:\.[IVX\d]+)*[.)]?\s+/iu, '')
    .replace(/\s+/gu, ' ')
    .trim()
    .toLowerCase();
}
// Ссылка на реальный заголовок, а не расчёт страниц по длине текста.
// Существующие поля Word и гиперссылки не перезаписываем.
function pageReferences(model: DocModel, paragraphs: XmlElement[], entries: number[]) {
  const root = paragraphs[0]?.ownerDocument?.documentElement;
  if (!root) return 0;
  const targets = new Map<string, Paragraph[]>();
  for (const p of model.paragraphs) {
    if (p.role !== 'part-heading' && !p.partId && !p.role.includes('heading')) continue;
    const label = key(p.text);
    const matches = targets.get(label) ?? [];
    matches.push(p);
    targets.set(label, matches);
  }
  const starts = descendants(root, NS.w, 'bookmarkStart');
  const names = new Set(starts.map((b) => wAttr(b, 'name')?.toLowerCase()));
  const ids = new Set(starts.map((b) => wAttr(b, 'id')));
  let id = 0,
    linked = 0;
  for (const i of entries) {
    const p = paragraphs[i - 1],
      entry = model.paragraphs[i - 1];
    if (
      !p ||
      !entry ||
      descendants(p, NS.w, 'hyperlink').length ||
      descendants(p, NS.w, 'fldSimple').length ||
      descendants(p, NS.w, 'instrText').some((node) => !/^\s*TOC\b/iu.test(node.textContent ?? ''))
    )
      continue;
    const label = key(entry.text.replace(/\t\s*\d+\s*$/u, ''));
    const matches = targets.get(label);
    const target = matches?.length === 1 ? matches[0] : undefined;
    if (!target) continue;
    const heading = paragraphs[target.index - 1];
    let number = wChildren(p, 'r')
      .reverse()
      .find((r) => wChild(r, 't'));
    // Word может сохранить название, табуляцию и номер в одном прогоне.
    const last = number && wChildren(number).at(-1);
    if (
      heading &&
      number &&
      last?.localName === 't' &&
      /^\s*\d+\s*$/u.test(last.textContent ?? '') &&
      wChild(number, 'tab')
    ) {
      const split = add(p, 'r');
      const format = wChild(number, 'rPr');
      if (format) split.appendChild(format.cloneNode(true));
      p.insertBefore(split, number.nextSibling);
      split.appendChild(last);
      number = split;
    }
    if (
      !heading ||
      !number ||
      !/^\s*\d+\s*$/u.test(number.textContent ?? '') ||
      wChildren(number).some((n) => n.localName !== 't' && n.localName !== 'rPr')
    )
      continue;
    while (ids.has(String(id)) || names.has('nkpage' + String(id))) id++;
    const name = 'NKPage' + String(id);
    const start = add(heading, 'bookmarkStart');
    setAttr(start, 'id', String(id));
    setAttr(start, 'name', name);
    heading.insertBefore(start, wChild(heading, 'pPr')?.nextSibling ?? heading.firstChild);
    setAttr(add(heading, 'bookmarkEnd'), 'id', String(id++));
    const field = add(p, 'fldSimple');
    setAttr(field, 'instr', ' PAGEREF ' + name + ' \\h ');
    setAttr(field, 'dirty', 'true');
    p.insertBefore(field, number);
    field.appendChild(number);
    linked++;
  }
  return linked;
}
export function formatLayout(
  layout: Layout,
  model: DocModel,
  paragraphs: XmlElement[],
  notes: string[],
) {
  const start = paragraphs[layout.index - 1];
  if (!start) return false;
  const section = model.sections[(model.paragraphs[layout.index - 1]?.sectionIndex ?? 1) - 1];
  const available = section
    ? section.pageWidthMm - section.marginsMm.left - section.marginsMm.right
    : 170;
  const width = Math.max(1, Math.min(9520, Math.floor(available * 56.69) - 100));
  if (layout.id === 'layout-table') return passport(start, width);
  if (layout.id === 'layout-title') {
    for (let i = 1; i <= layout.end; i++) {
      const p = paragraphs[i - 1];
      if (!p || model.paragraphs[i - 1]?.isEmpty) continue;
      const right = i >= layout.author && i < layout.city;
      const pr = plainParagraph(p, 'center', right ? Math.round((width * 4200) / 9520) : 0);
      spacing(
        pr,
        i === layout.index
          ? 1860
          : i === layout.author
            ? 1460
            : i === layout.approval
              ? 330
              : i === layout.city
                ? 2120
                : 0,
        360,
      );
      if (i === layout.topic && i < layout.author)
        for (const r of wChildren(p, 'r')) props(ensureFirst(r, 'rPr'), 'b', { val: 1 });
    }
    return true;
  }
  for (const i of layout.entries) {
    const p = paragraphs[i - 1];
    if (!p) continue;
    const pr = plainParagraph(p, 'left');
    const tabs = ensureChild(pr, 'tabs');
    for (const tab of wChildren(tabs, 'tab')) tabs.removeChild(tab);
    if ((model.paragraphs[i - 1]?.text.split('\t').length ?? 0) > 2) {
      const left = add(tabs, 'tab');
      setAttr(left, 'val', 'left');
      setAttr(left, 'pos', '810');
    }
    const right = add(tabs, 'tab');
    setAttr(right, 'val', 'right');
    setAttr(right, 'leader', 'dot');
    setAttr(right, 'pos', String(width));
  }
  const linked = pageReferences(model, paragraphs, layout.entries);
  notes.push(linked === layout.entries.length ? 'page-links' : 'check-pages');
  return true;
}
