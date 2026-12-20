// Этап 3 в браузере: сравнение двух версий и «Темы проекта» в редакторе.
import { expect, test, type Page } from '@playwright/test';
import { FIXTURES } from '../../scripts/lib/fixtures.ts';

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

async function upload(page: Page, name: string, bytes: Uint8Array): Promise<void> {
  await page.locator('#file').setInputFiles({ name, mimeType: DOCX, buffer: Buffer.from(bytes) });
  await expect(page.getByRole('status')).toContainText('Готово');
}

test.beforeEach(({ page }) => {
  page.on('pageerror', (error) => {
    throw error;
  });
});

test('новая версия файла: блок «было / стало» с исправленными замечаниями', async ({ page }) => {
  await page.goto('./');
  await upload(page, 'версия-1.docx', FIXTURES['PR-06']!.bad());
  await expect(page.locator('.compare')).toHaveCount(0);
  const selecting = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Сравнить с новой версией' }).click();
  await (
    await selecting
  ).setFiles({
    name: 'версия-2.docx',
    mimeType: DOCX,
    buffer: Buffer.from(FIXTURES['PR-06']!.good()),
  });
  const block = page.locator('.compare');
  // 3 пустых абзаца (PR-06) и доля пустых абзацев (VL-02).
  await expect(block).toContainText('Исправлено: 4');
  await expect(block).toContainText('Оценка');
  await expect(block.locator('.strike')).toHaveCount(1); // старое число зачёркнуто
  // История попыток: «версия-1» и «версия-2» — разные имена, а исправленная версия — та же работа.
  await upload(page, 'версия-2_исправлено.docx', FIXTURES['PR-06']!.good());
  await expect(page.locator('.history')).toContainText('→');
  await page.getByRole('button', { name: 'Очистить историю' }).click();
  await expect(page.locator('.history')).toHaveCount(0);
});

test('редактор: «Темы проекта» включают подсказку TH-03', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('link', { name: 'Требования' }).click();
  await page.getByLabel('Темы проекта').fill('История кино: люмьер, немое кино');
  await page.getByRole('button', { name: 'Применить' }).click();
  await expect(page.getByRole('status')).toContainText('применены');
  await upload(page, 'работа.docx', FIXTURES['TH-02']!.good());
  await expect(page.locator('.plan-item[data-rules~="TH-03"]')).toContainText('История кино');
});
