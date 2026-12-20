import { expect, it } from 'vitest';
import { buildDocx, HEADING_STYLES, p } from '../../scripts/lib/docx-builder.ts';
import { checkDocx } from '../../src/core/engine/index.ts';
import { fixDocx } from '../../src/core/fixer/index.ts';
import { BUILTIN_PROFILES } from '../../src/core/profiles/builtin.ts';
import { separateChecks } from '../../src/ui/checks.ts';
import { buildPlan } from '../../src/ui/plan-model.ts';

const school = BUILTIN_PROFILES.find((profile) => profile.id === 'school-custom')!;
it('титульный лист отделён от пропущенных разделов, приложение необязательно', () => {
  const report = checkDocx(buildDocx({ body: [p('Введение'), p('Выводы')] }), school);
  const checks = separateChecks(report);
  expect(checks).toHaveLength(4);
  expect(checks[0]?.issues.length).toBeGreaterThan(0);
  const parts = checks[3]!.issues.join(' ');
  expect(parts).toContain('Паспорт проекта');
  expect(parts).not.toMatch(/титульн|Приложени|Заключительная|Введение/i);
  const plan = buildPlan(report, school, new Set());
  expect(plan.actions.find((a) => a.id === 'title')?.results.map((r) => r.ruleId)).toContain(
    'ST-01',
  );
});
it('проверяет темы, пропускает подзаголовки и исправляет отступ и разрывы', () => {
  const doc = buildDocx({
    styles: HEADING_STYLES,
    body: [
      p('Введение'),
      p('Текст работы.', { pPr: '<w:ind w:firstLine="850"/>' }),
      p('Тема 2. Эксперимент'),
      p('Методы', { style: 'Heading2' }),
      p('Результаты', { style: 'Heading1' }),
      p('Итоги исследования.'),
    ],
  });
  const checks = separateChecks(checkDocx(doc, school));
  expect(checks[1]?.issues).toHaveLength(2);
  expect(checks[2]?.issues).toHaveLength(1);
  expect(checks[2]?.hint).toContain('1,1 см');
  const fixed = fixDocx(doc, school, ['PB-01', 'PR-03']);
  const after = separateChecks(checkDocx(fixed.bytes, school));
  for (const item of after.slice(1, 3)) {
    expect(item.checked).toBe(true);
    expect(item.issues).toEqual([]);
  }
});
it('распознаёт отдельно загруженный титульный лист без разрыва', () => {
  const report = checkDocx(
    buildDocx({
      body: [
        p('Школа № 1'),
        p('Индивидуальный итоговый проект по теме «Лес»'),
        p('Автор проекта Иванов'),
        p('Руководитель проекта Петров'),
        p('Работа допущена к защите'),
        p('Пояснительная записка'),
        p('Москва, 2026'),
      ],
    }),
    school,
  );
  expect(report.results.find((r) => r.ruleId === 'ST-01')?.status).toBe('pass');
  expect(separateChecks(report)[2]?.checked).toBe(false);
});
