// Режим учителя (бриф, раздел 10.5): несколько работ сразу, сводная таблица с сортировкой,
// экспорт в CSV, по клику — полный отчёт по работе.
import { computeScore } from '../core/engine/score.ts';
import type { Report, RuleResult } from '../core/engine/index.ts';
import type { Profile } from '../core/profiles/types.ts';
import { RULE_TEXTS } from '../i18n/rules-ru.ts';
import { ru } from '../i18n/ru.ts';
import { el } from './dom.ts';
import { copyText, downloadFile } from './export.ts';
import { buildPlan } from './plan-model.ts';
import type { MapParagraph } from '../worker/protocol.ts';
import { check } from './worker-client.ts';

interface Row {
  name: string;
  bytes: ArrayBuffer;
  report?: Report;
  map?: MapParagraph[];
  score?: number;
  errors: number;
  warnings: number;
  top: string[];
}

const WEIGHT = { error: 3, warning: 2, info: 1 } as const;

// Три главные проблемы: серьёзность × число мест.
function topProblems(report: Report): string[] {
  return report.results
    .filter((r): r is RuleResult => r.status === 'fail')
    .sort((a, b) => WEIGHT[b.severity] * b.findings.length - WEIGHT[a.severity] * a.findings.length)
    .slice(0, 3)
    .map((r) => RULE_TEXTS[r.ruleId]?.title ?? r.ruleId);
}

const countRules = (report: Report, severity: 'error' | 'warning'): number =>
  report.results.filter((r) => r.status === 'fail' && r.severity === severity).length;

// CSV для Excel: разделитель «;» и метка BOM, чтобы русские буквы открылись правильно.
export function rowsToCsv(
  rows: { name: string; score?: number; errors: number; warnings: number; top: string[] }[],
): string {
  const cell = (value: string | number | undefined): string =>
    `"${String(value ?? '').replace(/"/g, '""')}"`;
  const header = ru.teacherColumns.slice(0, 5).map(cell).join(';');
  const lines = rows.map((r) =>
    [r.name, r.score, r.errors, r.warnings, r.top.join(', ')].map(cell).join(';'),
  );
  return `\ufeff${[header, ...lines].join('\r\n')}\r\n`;
}

export function renderTeacher(
  getProfile: () => Profile,
  onOpen: (
    name: string,
    bytes: ArrayBuffer,
    report: Report,
    map: MapParagraph[],
    checkedProfile: Profile,
  ) => void,
): HTMLElement {
  let batch = getProfile();
  let rows: Row[] = [];
  let sortColumn = 0;
  let ascending = true;

  const status = el('p', { role: 'status', 'aria-live': 'polite' });
  const tableSlot = el('div', { class: 'table-wrap' });
  const csvButton = el('button', { type: 'button', class: 'secondary' }, ru.teacherCsv);
  csvButton.hidden = true;
  csvButton.addEventListener('click', () => {
    downloadFile(ru.teacherCsvName, rowsToCsv(rows), 'text/csv;charset=utf-8');
  });

  const sortValue = (row: Row): string | number => {
    switch (sortColumn) {
      case 1:
        return row.score ?? -1;
      case 2:
        return row.errors;
      case 3:
        return row.warnings;
      default:
        return row.name.toLowerCase();
    }
  };

  const renderTable = (): void => {
    const sorted = [...rows].sort((a, b) => {
      const x = sortValue(a);
      const y = sortValue(b);
      const order = x < y ? -1 : x > y ? 1 : 0;
      return ascending ? order : -order;
    });
    const head = ru.teacherColumns.map((title, i) => {
      if (i > 3) return el('th', { scope: 'col' }, title);
      const button = el(
        'button',
        { type: 'button', class: 'link', 'aria-label': ru.teacherSortBy(title) },
        title,
      );
      button.addEventListener('click', () => {
        ascending = sortColumn === i ? !ascending : true;
        sortColumn = i;
        renderTable();
      });
      const aria = sortColumn === i ? (ascending ? 'ascending' : 'descending') : 'none';
      return el('th', { scope: 'col', 'aria-sort': aria }, button);
    });
    const body = sorted.map((row) => {
      let open: HTMLButtonElement | undefined;
      let feedback: HTMLButtonElement | undefined;
      if (row.report) {
        const report = row.report;
        open = el('button', { type: 'button', class: 'link' }, ru.teacherOpenReport);
        open.addEventListener('click', () => {
          onOpen(row.name, row.bytes, report, row.map ?? [], batch);
        });
        // Готовый текст для ученика: оценка и три главных действия из плана исправления.
        feedback = el(
          'button',
          { type: 'button', class: 'link', 'aria-label': ru.teacherFeedbackLabel(row.name) },
          ru.teacherFeedback,
        );
        feedback.addEventListener('click', () => {
          const plan = buildPlan(report, batch, new Set());
          const items = plan.actions
            .filter((a) => a.severity !== 'info')
            .slice(0, 3)
            .map((a) => a.title);
          void copyText(ru.teacherFeedbackText(row.name, row.score, items)).then((ok) => {
            status.textContent = ok ? ru.teacherFeedbackCopied : ru.copyFailed;
          });
        });
      }
      return el(
        'tr',
        {},
        el('th', { scope: 'row' }, row.name),
        el('td', {}, row.report ? String(row.score ?? '—') : ru.teacherBroken),
        el('td', {}, String(row.errors)),
        el('td', {}, String(row.warnings)),
        el('td', {}, row.top.join('; ')),
        el('td', { class: 'row-actions' }, open, ' ', feedback),
      );
    });
    tableSlot.replaceChildren(
      el(
        'table',
        { class: 'teacher-table' },
        el('thead', {}, el('tr', {}, ...head)),
        el('tbody', {}, ...body),
      ),
    );
  };

  const input = el('input', {
    type: 'file',
    multiple: '',
    accept: '.docx',
    class: 'visually-hidden',
    'aria-label': ru.teacherChoose,
    tabindex: '-1',
  });
  const choose = el('button', { type: 'button', class: 'primary' }, ru.teacherChoose);
  choose.addEventListener('click', () => {
    input.click();
  });
  input.addEventListener('change', () => {
    const files = [...(input.files ?? [])];
    input.value = '';
    runBatch(files);
  });
  function runBatch(files: File[]): void {
    if (!files.length || choose.disabled) return;
    if (files.some((file) => !file.name.toLowerCase().endsWith('.docx'))) {
      status.textContent =
        'Выберите только файлы DOCX. Отдельный PDF можно проверить на главной странице.';
      return;
    }
    void (async () => {
      batch = getProfile();
      const used = tableSlot.parentElement?.querySelector('.batch-used');
      if (used) used.textContent = 'Результаты по требованиям «' + batch.title + '»';
      choose.disabled = true;
      tableSlot.replaceChildren();
      rows = [];
      csvButton.hidden = true;
      // По одной работе: Worker один, а таблица заполняется по мере проверки.
      for (const [i, file] of files.entries()) {
        status.textContent = ru.teacherProgress(i, files.length);
        const bytes = await file.arrayBuffer();
        const response = await check(bytes, batch, file.name);
        rows.push(
          response.ok
            ? {
                name: file.name,
                bytes,
                report: response.report,
                map: response.map,
                score: computeScore(response.report).total,
                errors: countRules(response.report, 'error'),
                warnings: countRules(response.report, 'warning'),
                top: topProblems(response.report),
              }
            : { name: file.name, bytes, errors: 0, warnings: 0, top: [] },
        );
        renderTable();
      }
      status.textContent = ru.teacherDone(files.length);
      csvButton.hidden = false;
    })()
      .catch(() => {
        status.textContent =
          'Не удалось прочитать файл. Проверьте доступ к документам и повторите выбор.';
      })
      .finally(() => {
        choose.disabled = false;
      });
  }
  const upload = el(
    'div',
    { class: 'batch-upload' },
    choose,
    el('span', { class: 'soft' }, 'или перетащите сюда файлы DOCX'),
    input,
  );
  upload.addEventListener('dragover', (event) => {
    event.preventDefault();
    upload.classList.add('over');
  });
  upload.addEventListener('dragleave', (event) => {
    if (!upload.contains(event.relatedTarget as Node | null)) upload.classList.remove('over');
  });
  upload.addEventListener('drop', (event) => {
    event.preventDefault();
    event.stopPropagation();
    upload.classList.remove('over');
    runBatch([...(event.dataTransfer?.files ?? [])]);
  });
  return el(
    'section',
    { class: 'teacher', 'aria-labelledby': 'teacher-title' },
    el('h1', { id: 'teacher-title', tabindex: '-1' }, ru.teacherTitle),
    el('p', { class: 'muted' }, ru.teacherIntro),
    el(
      'p',
      {},
      'Для следующей проверки · ',
      el('b', { class: 'batch-profile' }, getProfile().title),
      ' ',
      el('a', { href: '#/profile' }, 'Изменить'),
    ),
    upload,
    el('p', { class: 'batch-used' }),
    csvButton,
    status,
    tableSlot,
  );
}
