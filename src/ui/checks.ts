import type { Report } from '../core/engine/index.ts';

import { el } from './dom.ts';

export function separateChecks(report: Report) {
  const active = report.results.filter((r) => r.status !== 'disabled');
  const find = (id: string) => active.find((r) => r.ruleId === id);
  const titleIds = ['ST-01', 'ST-10', 'NM-03'];
  const title = active.filter((r) => titleIds.includes(r.ruleId));
  const order = find('ST-08');
  const pages = find('PB-01');
  const indent = find('PR-03');
  const missing = order?.metrics.missing;
  const checks = [];
  if (title.length)
    checks.push({
      name: 'Титульный лист',
      checked:
        title.some((r) => r.status === 'pass' || r.status === 'fail') &&
        !title.some((r) => r.status === 'crashed'),
      issues: active.flatMap((r) =>
        r.findings
          .filter((f) => titleIds.includes(r.ruleId) || f.location.group === 'title-page')
          .map((f) => f.message),
      ),
      hint: 'Проверьте реквизиты по образцу школы.',
    });
  if (pages)
    checks.push({
      name: 'Новая тема с новой страницы',
      checked: pages.checked > 0,
      issues: pages.findings.map((f) => f.message),
      hint: pages.checked
        ? 'Проверено заголовков — ' +
          String(pages.checked) +
          '. Перед новой темой поставьте разрыв страницы (Ctrl+Enter).'
        : 'Не найдено заголовков, перед которыми нужен разрыв страницы.',
    });
  if (indent)
    checks.push({
      name: 'Красная строка',
      checked: indent.checked > 0,
      issues: indent.findings
        .slice(0, 5)
        .map((f) => 'Абзац ' + String(f.location.paragraphIndex) + '. ' + f.message),
      hint: indent.checked
        ? 'Отступ первой строки — ' +
          String(indent.metrics.expected) +
          '. Проверено абзацев — ' +
          String(indent.checked) +
          '. С ошибкой — ' +
          String(indent.affected) +
          '.'
        : 'Не найдено абзацев основного текста.',
    });
  if (order)
    checks.push({
      name: 'Недостающие части работы',
      checked: Array.isArray(missing),
      issues: Array.isArray(missing)
        ? missing.map((t) => 'Не найден раздел «' + String(t) + '».')
        : [],
      hint:
        Array.isArray(missing) && !missing.length
          ? 'Все обязательные разделы найдены.'
          : 'Сверьте заголовки разделов с требованиями школы.',
    });
  return checks;
}

export function renderChecks(report: Report) {
  const checks = separateChecks(report);
  if (!checks.length) return undefined;
  return el(
    'section',
    { class: 'folds checks', 'aria-label': 'Отдельные проверки' },
    ...checks.map(({ name, checked, issues, hint }) =>
      el(
        'details',
        { class: 'check-item ' + (issues.length ? 'flagged' : checked ? 'clear' : 'skipped') },
        el(
          'summary',
          {},
          name,
          el(
            'span',
            { class: issues.length ? 'check-alert' : 'soft' },
            issues.length ? 'Есть замечания' : checked ? 'Всё в порядке' : 'Не проверено',
          ),
        ),
        el('p', {}, hint),
        issues.length > 0 && el('ul', {}, ...issues.map((issue) => el('li', {}, issue))),
      ),
    ),
  );
}
