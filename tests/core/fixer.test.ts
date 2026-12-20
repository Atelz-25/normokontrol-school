import { schoolDoc } from '../../scripts/lib/school-doc.ts';
// Автоисправление: круговые тесты (бриф, раздел 11). Исправленный файл снова читается
// нашим же читателем, текст не меняется (кроме задуманных замен), остальные части архива
// остаются байт в байт, исходные байты не трогаются.
import { existsSync, readFileSync } from 'node:fs';
import { unzipSync, zipSync, strToU8 } from 'fflate';
import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import { describe, expect, it } from 'vitest';
import { FIXTURES } from '../../scripts/lib/fixtures.ts';
import { checkDocx, type Report } from '../../src/core/engine/index.ts';
import { FIXABLE, fixDocx } from '../../src/core/fixer/index.ts';
import { ensureChild } from '../../src/core/fixer/ooxml.ts';
import { BUILTIN_PROFILES } from '../../src/core/profiles/builtin.ts';
import { readDocx } from '../../src/core/reader/index.ts';
import { NS } from '../../src/core/xml.ts';

const school = BUILTIN_PROFILES.find((profile) => profile.id === 'school-custom')!;
const result = (report: Report, id: string) => report.results.find((r) => r.ruleId === id);

// Текст абзацев с текстом; пробелы и вид тире нормализуем — их как раз и исправляем.
const texts = (bytes: Uint8Array): string[] =>
  readDocx(bytes)
    .paragraphs.filter((p) => !p.isEmpty)
    .map((p) =>
      p.text
        .replace(/[\s\u00a0]+/g, ' ')
        .replace(/[–-]/g, '-')
        .replace(/ ([,;:!?.)»\]])/g, '$1')
        .replace(/([(«[]) /g, '$1')
        .trim(),
    );

// TY-02 исправляется частично: лишний пробел убираем, а пробел «после» ставить не берёмся.
const PARTIAL = new Set(['TY-02']);

describe('исправление каждого правила на его «плохой» фикстуре', () => {
  for (const id of FIXABLE.filter((ruleId) => FIXTURES[ruleId])) {
    it(`${id}: после исправления замечаний ${PARTIAL.has(id) ? 'меньше' : 'нет'}, текст тот же`, () => {
      const bad = FIXTURES[id]!.bad();
      const copy = bad.slice();
      const before = result(checkDocx(bad, school), id)!;
      const fixed = fixDocx(bad, school, [id]);
      const after = result(checkDocx(fixed.bytes, school), id)!;
      if (PARTIAL.has(id)) expect(after.findings.length).toBeLessThan(before.findings.length);
      else expect(after.status, JSON.stringify(after.findings.map((f) => f.message))).toBe('pass');
      expect(fixed.applied[id]).toBeGreaterThan(0);
      expect(texts(fixed.bytes)).toEqual(texts(bad));
      expect(bad).toEqual(copy); // исходные байты не изменились
    });
  }
});

describe('целостность архива', () => {
  it('все части, кроме word/document.xml, остаются байт в байт', () => {
    const bad = FIXTURES['PR-06']!.bad();
    const fixed = fixDocx(bad, school, FIXABLE);
    const a = unzipSync(bad);
    const b = unzipSync(fixed.bytes);
    expect(Object.keys(b).sort()).toEqual(Object.keys(a).sort());
    for (const name of Object.keys(a))
      if (name !== 'word/document.xml') expect(b[name], name).toEqual(a[name]);
  });

  it('образцовая работа: исправлять нечего, файл читается так же', () => {
    const model = readFileSync(new URL('../../fixtures/good/model-note.docx', import.meta.url));
    const fixed = fixDocx(model, school, FIXABLE);
    expect(fixed.applied).toEqual({});
    expect(texts(fixed.bytes)).toEqual(texts(model));
  });
});

describe('порядок свойств по схеме OOXML', () => {
  it('w:spacing встаёт перед w:jc, w:pageBreakBefore — после w:keepNext', () => {
    const doc = new DOMParser().parseFromString(
      `<w:pPr xmlns:w="${NS.w}"><w:keepNext/><w:jc w:val="both"/></w:pPr>`,
      'text/xml',
    );
    const pPr = doc.documentElement!;
    ensureChild(pPr, 'spacing');
    ensureChild(pPr, 'pageBreakBefore');
    const order = Array.from(pPr.childNodes).map((n) => (n as { localName?: string }).localName);
    expect(order).toEqual(['keepNext', 'pageBreakBefore', 'spacing', 'jc']);
    expect(new XMLSerializer().serializeToString(doc)).toContain('<w:spacing/>');
  });
});

const sampleUrl = new URL('../../fixtures/real/sample-v2.docx', import.meta.url);
describe.skipIf(!existsSync(sampleUrl))('прошлая работа (личный файл, может отсутствовать)', () => {
  it('эксперимент из RULES-SCHOOL, раздел 5: после исправления PB-01 и PR-10 в тексте нет', () => {
    const bytes = readFileSync(sampleUrl);
    const fixed = fixDocx(bytes, school, [
      'PR-06',
      'PR-10',
      'PB-01',
      'PR-09',
      'PG-02',
      'PG-03',
      'PG-04',
      'PG-05',
    ]);
    const report = checkDocx(fixed.bytes, school);
    expect(result(report, 'PB-01')?.status).toBe('pass');
    expect(result(report, 'PR-09')?.status).toBe('pass');
    expect(result(report, 'PG-02')?.status).toBe('pass');
    // Титульный лист не трогаем: там остаются только «замечания» (warning).
    for (const id of ['PR-06', 'PR-10'])
      expect(
        result(report, id)?.groups.filter((g) => g.key !== 'title-page'),
        id,
      ).toEqual([]);
    expect(texts(fixed.bytes)).toEqual(texts(bytes));
  });
});

it('правка одного отступа сохраняет остальные замечания того же правила', () => {
  const id = 'PR-03';
  const bytes = FIXTURES[id]!.bad();
  const positions = (b: Uint8Array) =>
    result(checkDocx(b, school), id)!.findings.map((f) => f.location.paragraphIndex);
  const before = positions(bytes);
  expect(before.length).toBeGreaterThan(1);
  const fixed = fixDocx(bytes, school, [id], undefined, { [id]: [before[0]!] });
  expect(positions(fixed.bytes)).toEqual(before.slice(1));
  expect(positions(bytes)).toEqual(before);
});

it('потерянная связь со стилями восстанавливается отдельно, без изменения остальных связей', () => {
  const parts = unzipSync(FIXTURES['PR-03']!.bad());
  const rels = 'word/_rels/document.xml.rels';
  parts[rels] = strToU8(
    '<Relationships xmlns="' +
      NS.rel +
      '"><Relationship Id="rIdStyles" Type="' +
      NS.r +
      '/footer" Target="footer1.xml"/></Relationships>',
  );
  const bytes = zipSync(parts);
  expect(checkDocx(bytes, school).unlinkedStyles).toBe(true);
  expect(checkDocx(fixDocx(bytes, school, ['PR-03']).bytes, school).unlinkedStyles).toBe(true);
  const output = fixDocx(bytes, school, ['link-styles']).bytes;
  expect(checkDocx(output, school).unlinkedStyles).toBeFalsy();
  const updated = unzipSync(output);
  expect(updated['word/styles.xml']).toEqual(parts['word/styles.xml']);
  const xml = new TextDecoder().decode(updated[rels]);
  expect(xml).toContain('Id="rIdStyles1"');
  expect(xml).toContain('Target="footer1.xml"');
});

describe('Оформление по школьному образцу', () => {
  const bytes = schoolDoc();
  const inspect = (b: Uint8Array) => checkDocx(b, school).layout?.map((x) => x.id);
  const ids = ['layout-title', 'layout-table', 'layout-toc'];
  const xml = (b: Uint8Array) => new TextDecoder().decode(unzipSync(b)['word/document.xml']);
  it('правки независимы и при повторной проверке пропадают', () => {
    expect(inspect(bytes)).toEqual(ids);
    for (const id of ids)
      expect(inspect(fixDocx(bytes, school, [id]).bytes)).toEqual(ids.filter((key) => key !== id));
    const fixed = fixDocx(bytes, school, ids);
    expect(inspect(fixed.bytes)).toEqual([]);
    expect(readDocx(fixed.bytes).paragraphs.map((p) => p.text)).toEqual(
      readDocx(bytes).paragraphs.map((p) => p.text),
    );
    expect(xml(fixed.bytes)).toContain('w:before="1860"');
    expect(xml(fixed.bytes)).toContain('<w:insideV');
    expect(xml(fixed.bytes)).toContain('w:leader="dot"');
    expect(xml(fixed.bytes)).toContain('PAGEREF NKPage');
    expect(fixDocx(fixed.bytes, school, ids).applied).toEqual({});
  });
  it('не меняет посторонние таблицы и объединённые ячейки', () => {
    const other = schoolDoc({
      passportRows: [
        ['А', 'Б'],
        ['1', '2'],
        ['3', '4'],
      ],
    });
    expect(inspect(other)).not.toContain('layout-table');
    const parts = unzipSync(bytes);
    parts['word/document.xml'] = strToU8(
      xml(bytes).replace('<w:tc>', '<w:tc><w:tcPr><w:vMerge w:val="restart"/></w:tcPr>'),
    );
    expect(inspect(zipSync(parts))).not.toContain('layout-table');
  });
});
