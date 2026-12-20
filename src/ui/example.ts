import { schoolDoc, TITLE_LINES } from '../../scripts/lib/school-doc.ts';
import { p } from '../../scripts/lib/docx-builder.ts';

export function exampleFile() {
  const bytes = schoolDoc({
    titleLines: TITLE_LINES.filter((line) => !line.startsWith('Руководитель')),
    extraBody: [
      p('Мы решили показать, как проходит один день в школе глазами первоклассника.', {
        pPr: '<w:ind w:firstLine="0"/>',
      }),
      p('Главные герои  фильма — ученики и учителя нашей школы.'),
      p('Для съёмок мы выбрали три места — класс, библиотеку и школьный двор.', {
        rPr: '<w:sz w:val="32"/>',
      }),
      p('Сначала мы составили план, а затем разделили его на сцены.', {
        pPr: '<w:jc w:val="left"/>',
      }),
    ],
    parts: { conclusion: null },
  });
  return new File([new Uint8Array(bytes)], 'Как снять короткий фильм.docx', {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}
