// Сквозные тесты в настоящем браузере: загрузка → отчёт, профили, приватность,
// доступность, повреждённые файлы и большой файл.
import { expect, test, type Page } from '@playwright/test';
import { buildDocx, p } from '../../scripts/lib/docx-builder.ts';
import { FIXTURES } from '../../scripts/lib/fixtures.ts';
import { seriousViolations } from './axe.ts';

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

async function upload(page: Page, name: string, bytes: Uint8Array, mimeType = DOCX): Promise<void> {
  await page.locator('#file').setInputFiles({ name, mimeType, buffer: Buffer.from(bytes) });
}

// Любая необработанная ошибка на странице — провал теста.
test.beforeEach(({ page }) => {
  page.on('pageerror', (error) => {
    throw error;
  });
});

test('загрузка → вердикт и план исправления', async ({ page }) => {
  await page.goto('./');
  await upload(page, 'работа.docx', FIXTURES['PR-06']!.bad());
  await expect(page.getByRole('status')).toContainText('Готово');
  await expect(page.getByRole('heading', { level: 1, name: 'Пока рано сдавать' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'План исправления' })).toBeVisible();
  await expect(page.locator('.plan-item[data-rules~="PR-06"]')).toContainText(
    'Убрать пустые строки между абзацами',
  );
});

test('смена профиля перепроверяет тот же файл', async ({ page }) => {
  await page.goto('./');
  await upload(page, 'работа.docx', FIXTURES['FT-02']!.good());
  await expect(page.getByRole('status')).toContainText('Готово');
  // В типовом профиле размер шрифта 14 pt, а файл набран 12 pt.
  await expect(page.locator('.plan-item[data-rules~="FT-02"]')).toHaveCount(0);
  await page.getByRole('link', { name: 'Требования', exact: true }).click();
  await page.getByLabel('Выбор профиля').selectOption('school-default');
  await page.getByRole('link', { name: 'Мой отчёт' }).click();
  await expect(page.locator('.plan-item[data-rules~="FT-02"]')).toBeVisible();
});

test('повреждённый и чужой файл: понятное сообщение, без падения', async ({ page }) => {
  await page.goto('./');
  await upload(page, 'сломан.docx', new TextEncoder().encode('это не docx'));
  await expect(page.getByRole('status')).toContainText('не похоже на файл Word');
  await upload(page, 'старый.doc', new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]), 'application/msword');
  await expect(page.getByRole('status')).toContainText('.doc');
});

test('приватность: при проверке нет запросов на чужие адреса, CSP на месте', async ({
  page,
  baseURL,
}) => {
  const origin = new URL(baseURL ?? '').origin;
  const foreign: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.origin !== origin && url.protocol !== 'blob:' && url.protocol !== 'data:')
      foreign.push(url.href);
  });
  await page.goto('./');
  const csp = await page
    .locator('meta[http-equiv="Content-Security-Policy"]')
    .getAttribute('content');
  expect(csp).toContain("connect-src 'none'");
  await upload(page, 'работа.docx', FIXTURES['PB-01']!.bad());
  await expect(page.getByRole('status')).toContainText('Готово');
  expect(foreign).toEqual([]);
});

test('доступность: нет серьёзных нарушений на главной и в отчёте', async ({ page }) => {
  await page.goto('./');
  expect(await seriousViolations(page)).toEqual([]);
  await upload(page, 'работа.docx', FIXTURES['PR-10']!.bad());
  await expect(page.getByRole('status')).toContainText('Готово');
  expect(await seriousViolations(page)).toEqual([]);
});

test('файл 10 МБ: проверка завершается, страница не зависает', async ({ page }) => {
  // 3000 абзацев текста и «картинка» на 9,5 МБ — как типичная работа с фотографиями.
  const body = Array.from({ length: 3000 }, (_, i) =>
    p(`Абзац номер ${i} с обычным текстом для проверки скорости.`),
  );
  const image = new Uint8Array(9.5 * 1024 * 1024).map((_, i) => (i * 2654435761) >>> 24);
  const big = buildDocx({ body, binaryParts: { 'word/media/image1.png': image } });
  expect(big.length).toBeGreaterThan(9.5 * 1024 * 1024);

  await page.goto('./');
  // «Длинная задача» — когда главный поток занят дольше 50 мс и страница не отвечает.
  // Считаем только задачи после выбора файла: передача 10 МБ из Playwright в страницу
  // (это не наш код) идёт раньше.
  await page.evaluate(() => {
    const w = window as unknown as { longest: number; chosenAt: number };
    w.longest = 0;
    w.chosenAt = Infinity;
    document.getElementById('file')?.addEventListener(
      'change',
      () => {
        w.chosenAt = performance.now();
      },
      { capture: true },
    );
    new PerformanceObserver((list) => {
      for (const task of list.getEntries()) {
        if (task.startTime > w.chosenAt) w.longest = Math.max(w.longest, task.duration);
      }
    }).observe({ type: 'longtask' });
  });
  const started = Date.now();
  await upload(page, 'большая.docx', big);
  await expect(page.getByRole('status')).toContainText('Готово', { timeout: 30_000 });
  const longest = await page.evaluate(() => (window as unknown as { longest: number }).longest);
  console.log(
    `10 МБ: ${Date.now() - started} мс, самая длинная задача главного потока ${Math.round(longest)} мс`,
  );
  expect(longest).toBeLessThan(200);
});

test('четыре отдельные проверки в отчёте DOCX', async ({ page }) => {
  await page.goto('./');
  await upload(page, 'работа.docx', FIXTURES['PR-03']!.bad());
  const checks = page.getByRole('region', { name: 'Отдельные проверки' });
  await expect(checks.locator('summary')).toHaveCount(4);
  await checks.locator('summary').filter({ hasText: 'Красная строка' }).click();
  await expect(checks.getByText(/Отступ первой строки — 1,1 см/)).toBeVisible();
  await checks.locator('summary').filter({ hasText: 'Недостающие части работы' }).click();
  await expect(checks.getByText('Не найден раздел «Введение».')).toBeVisible();
});

test('телефон — из замечания к абзацу и обратно к тому же пункту', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');
  await upload(page, 'проект.docx', FIXTURES['PR-03']!.bad());
  const jump = page.locator('#action-indent').getByRole('button', { name: 'Показать в тексте' });
  await jump.click();
  await expect(page.locator('.preview-list li:focus')).toHaveCount(1);
  await page.locator('.bottombar').getByRole('button', { name: 'К плану' }).click();
  await expect(jump).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test('поиск в редакторе и выбор другого документа без сравнения', async ({ page }) => {
  await page.goto('./');
  await page.locator('.nav-profile').click();
  await page.getByRole('button', { name: 'Настроить правила' }).click();
  const search = page.getByLabel('Поиск правил');
  await expect(search).toBeFocused();
  await search.fill('PR-03');
  await expect(page.locator('.rule-row:visible')).toHaveCount(1);
  await expect(page.locator('#en-PR-03')).toBeVisible();
  await page.getByRole('button', { name: 'Очистить поиск' }).click();
  await expect(page.locator('#en-PR-05')).toBeVisible();
  await page.locator('.nav-check').click();
  await upload(page, 'первый.docx', FIXTURES['PR-03']!.bad());
  const choosing = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Другой файл' }).click();
  await (
    await choosing
  ).setFiles({
    name: 'второй.docx',
    mimeType: DOCX,
    buffer: Buffer.from(FIXTURES['PR-03']!.good()),
  });
  await expect(page.locator('.file-name')).toHaveText('второй.docx');
  await expect(page.locator('.compare')).toHaveCount(0);
});

test('Редактор — предпросмотр, отмена и проверка скачанной копии', async ({ page }) => {
  await page.goto('./');
  await page.getByText('Открыть пример в редакторе').click();
  const editor = page.locator('#nk-edit');
  const click = (name: string) => editor.getByRole('button', { name, exact: true }).click();
  await expect(editor.locator('.hit')).toHaveCSS('text-indent', '0px');
  await click('Будет');
  await expect(editor.locator('.hit.after')).not.toHaveCSS('text-indent', '0px');
  await click('Исправить');
  await expect(editor.locator('.counts')).toContainText('Автоматически — 6');
  await click('Отменить');
  await click('Автокоррекция · 7');
  await expect(editor.locator('.pick')).toHaveCount(7);
  await expect(
    editor.locator('.pick').filter({ hasText: 'Титульный лист по образцу' }),
  ).toBeVisible();
  await expect(
    editor.locator('.pick').filter({ hasText: 'Таблица паспорта проекта' }),
  ).toBeVisible();
  await expect(editor.locator('.pick').filter({ hasText: 'Содержание с точками' })).toBeVisible();
  await click('Применить · 7');
  const downloaded = page.waitForEvent('download');
  await click('Скачать копию');
  const download = await downloaded;
  const buffer = await import('node:fs/promises').then(async (fs) =>
    fs.readFile(await download.path()),
  );
  await upload(page, download.suggestedFilename(), buffer);
  await expect(page.locator('.file-name')).toHaveText(download.suggestedFilename());
  await expect(editor.locator('.counts')).toContainText('Автоматически — 0');
  await page.setViewportSize({ width: 390, height: 844 });
  await click('В тексте');
  await expect(editor.locator('.ed-sheet')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
