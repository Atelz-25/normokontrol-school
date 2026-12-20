import type { DocModel } from '../model/types.ts';
import { wAttr, wChild, wChildren, NS, type XmlElement } from '../xml.ts';

export const layoutLabels: Record<string, string> = {
  'layout-title': 'Титульный лист по образцу',
  'layout-table': 'Таблица паспорта проекта',
  'layout-toc': 'Содержание с точками и номерами страниц',
};
export type Layout =
  | {
      id: 'layout-title';
      index: number;
      author: number;
      approval?: number;
      city: number;
      topic: number;
      end: number;
    }
  | { id: 'layout-table'; index: number }
  | { id: 'layout-toc'; index: number; entries: number[] };

export const edges = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'];
export function tableLayout(table: XmlElement): 'ready' | 'plain' | 'complex' {
  const rows = wChildren(table, 'tr');
  const pr = wChild(table, 'tblPr');
  const grid = wChild(table, 'tblGrid');
  if (
    !rows.length ||
    rows.some((row) => wChildren(row, 'tc').length !== 2) ||
    [
      'gridSpan',
      'vMerge',
      'hMerge',
      'tbl',
      'gridBefore',
      'gridAfter',
      'tblGridChange',
      'tblPrChange',
    ].some((key) => table.getElementsByTagNameNS(NS.w, key).length > 0) ||
    (grid && wChildren(grid, 'gridCol').length > 2) ||
    wChild(pr, 'tblpPr')
  )
    return 'complex';
  const border = wChild(pr, 'tblBorders');
  const visible = (node?: XmlElement) => !['nil', 'none', ''].includes(wAttr(node, 'val') ?? '');
  const cells = rows.flatMap((row) => wChildren(row, 'tc'));
  const framed =
    edges.every((k) => visible(wChild(border, k))) ||
    cells.every((cell) =>
      edges.slice(0, 4).every((k) => visible(wChild(wChild(wChild(cell, 'tcPr'), 'tcBorders'), k))),
    );
  return framed &&
    grid &&
    wChildren(grid, 'gridCol').length === 2 &&
    wAttr(wChild(pr, 'tblLayout'), 'type') === 'fixed'
    ? 'ready'
    : 'plain';
}

export function schoolLayout(doc: DocModel): Layout[] {
  const result: Layout[] = [];
  const cover = doc.paragraphs.filter((p) => p.zone === 'title-page');
  const lines = cover.filter((p) => !p.isEmpty);
  const topic = lines.find((p) => /индивидуальн.*проект|проект по теме/iu.test(p.text));
  const author = lines.find((p) => /^\s*(автор|выполнил)/iu.test(p.text));
  const approval = lines.find((p) => /допущен[ао]?\s+к\s+защите/iu.test(p.text));
  const city = lines.at(-2),
    year = lines.at(-1);
  // Не сдвигаем уже расставленные вручную блоки и подписи.
  if (
    topic &&
    author &&
    city &&
    year &&
    topic.index > 1 &&
    topic.index < author.index &&
    author.index < city.index &&
    /^\s*(?:19|20)\d\d(?:\s*г\.?)?\s*$/u.test(year.text) &&
    cover.length <= 14 &&
    !cover.some(
      (p) =>
        p.table ||
        p.containsDrawing ||
        p.endsSection ||
        p.pageBreakAtStart ||
        p.text.includes('___'),
    ) &&
    cover.length - lines.length <= 2 &&
    topic.format.spaceBeforePt < 50 &&
    author.format.spaceBeforePt < 45
  ) {
    result.push({
      id: 'layout-title',
      index: topic.index,
      topic: topic.index + 1,
      author: author.index,
      city: city.index,
      end: year.index,
      approval: approval?.index,
    });
  }
  for (const table of doc.tables) {
    if (
      table.role === 'passport-table' &&
      table.layout === 'plain' &&
      table.firstColumnTexts.filter((text) =>
        /^\s*(тема|учебный предмет|цель|задачи|актуальность|вид проекта|аннотация|сроки реализации|ожидаемые результаты)/iu.test(
          text,
        ),
      ).length >= 3
    )
      result.push({ id: 'layout-table', index: table.firstParagraph });
  }
  const entries = doc.paragraphs.filter(
    (p) => p.role === 'toc-entry' && !p.table && !p.containsDrawing && /\t\s*\d+\s*$/u.test(p.text),
  );
  const first = entries.find((p) => !p.dotLeader);
  if (first)
    result.push({ id: 'layout-toc', index: first.index, entries: entries.map((p) => p.index) });
  return result;
}
