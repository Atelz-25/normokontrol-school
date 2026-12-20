import './editor.css';
import { layoutLabels } from '../core/engine/layout.ts';
import type { Report } from '../core/engine/index.ts';
import type { PreviewParagraph } from '../core/engine/passport.ts';
import type { Profile } from '../core/profiles/types.ts';
import type { Finding } from '../core/rules/types.ts';
import { FIXABLE } from '../core/fixer/fixable.ts';
import type { MapParagraph } from '../worker/protocol.ts';
import { RULE_TEXTS } from '../i18n/rules-ru.ts';
import { ru } from '../i18n/ru.ts';
import { el } from './dom.ts';
import { downloadFile } from './export.ts';
import { fix } from './worker-client.ts';

const paths = {
  logo: 'M5 3h10l4 4v14H5z M14 3v6h5 M8 14l3 3 5-5',
  file: 'M5 3h10l4 4v14H5z M14 3v6h5 M8 13h8M8 17h6',
  auto: 'm4 18 12-12 3 3L7 21zM12 10l3 3M5 3v6M2 6h6M19 14v6M16 17h6M19 1v4M17 3h4',
  check: 'M4 12l5 5L20 6',
  undo: 'M9 4 4 9l5 5M4 9h10a6 6 0 1 1 0 12h-3',
  left: 'm15 5-7 7 7 7',
  right: 'm9 5 7 7-7 7',
  pin: 'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  pen: 'm3 21 1-5L16 4q2-2 4 0t0 4L8 20zM13 7l4 4',
  list: 'M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1',
};

type Icon = keyof typeof paths;
function icon(name: Icon) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  for (const [key, value] of Object.entries({
    class: 'icon',
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '1.8',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
  }))
    svg.setAttribute(key, value);
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', paths[name]);
  svg.append(path);
  return svg;
}
function button(label: string, cls: string, action: () => void, symbol?: Icon, pressed?: boolean) {
  const b = el('button', { type: 'button', class: cls }, symbol && icon(symbol), label);
  if (pressed !== undefined) b.setAttribute('aria-pressed', String(pressed));
  b.onclick = action;
  return b;
}
const box = (cls: string, ...children: (Node | string | false | undefined)[]) =>
  el('div', { class: cls }, ...children);
const styleLink = 'link-styles';
const styleTitle = 'Подключить стили Word';
const auto = (f: Finding) =>
  f.ruleId === styleLink ||
  Object.hasOwn(layoutLabels, f.ruleId) ||
  (f.autoFixable && FIXABLE.includes(f.ruleId) && indexOf(f) !== undefined);
const indexOf = (f: Finding) => f.location.paragraphIndex ?? f.location.sectionIndex;
const title = (f: Finding) =>
  f.ruleId === styleLink
    ? styleTitle
    : (layoutLabels[f.ruleId] ?? RULE_TEXTS[f.ruleId]?.title ?? f.ruleId);
function location(f: Finding) {
  const l = f.location;
  if (f.ruleId === 'ST-01' && !l.paragraphIndex) return 'Титульный лист';
  if (f.ruleId === 'FN-01') return 'Имя файла';
  return (
    [
      l.group === 'title-page' ? 'Титульный лист' : l.group === 'toc' ? 'Содержание' : '',
      l.approxPage ? '≈ стр. ' + String(l.approxPage) : '',
      l.paragraphIndex
        ? 'Абзац ' + String(l.paragraphIndex)
        : l.sectionIndex
          ? 'Раздел ' + String(l.sectionIndex)
          : '',
    ]
      .filter(Boolean)
      .join(' · ') || 'Весь документ'
  );
}
function findings(report: Report) {
  const list = report.results
    .flatMap((r) => (r.status === 'fail' ? r.findings : []))
    .sort(
      (a, b) => (a.location.paragraphIndex ?? Infinity) - (b.location.paragraphIndex ?? Infinity),
    );
  for (const layout of report.layout ?? []) {
    const group =
      layout.id === 'layout-title' ? 'title-page' : layout.id === 'layout-toc' ? 'toc' : undefined;
    list.push({
      ruleId: layout.id,
      autoFixable: true,
      severity: 'warning',
      location: { paragraphIndex: layout.index, group },
      message:
        layout.id === 'layout-title'
          ? 'Разнесём название проекта, данные автора и год по высоте листа. Тему выделим полужирным.'
          : layout.id === 'layout-table'
            ? 'Добавим границы и закрепим ширину двух столбцов. Для ответов оставим больше места.'
            : 'Выровняем номера по правому краю и добавим точки. Word пересчитает номера при открытии, если удалось связать их с заголовками.',
    });
  }
  if (report.unlinkedStyles)
    list.unshift({
      ruleId: styleLink,
      autoFixable: true,
      severity: 'warning',
      message:
        'Word не видит стили файла. Подключите их, чтобы восстановить шрифт и интервалы. Это может изменить расположение текста на страницах.',
      location: {},
      expected: 'Word будет использовать стили документа. Предпросмотр уже учитывает их.',
    });
  return list;
}
function fragments(report: Report) {
  const pages: PreviewParagraph[][] = [];
  let page: PreviewParagraph[] = [];
  for (const p of report.preview) {
    if (
      !page.length ||
      page[0]?.passportCell?.table !== p.passportCell?.table ||
      page.length >= (p.passportCell ? 60 : 9) ||
      p.breakBefore ||
      p.approxPage !== page[0]?.approxPage ||
      p.section !== page[0]?.section
    ) {
      page = [];
      pages.push(page);
    }
    page.push(p);
  }
  return pages;
}
function paragraph(p: PreviewParagraph, selected?: Finding, after = false) {
  const node = el('p', {});
  const fmt = p.format;
  if (fmt) {
    const spacing = fmt.lineSpacing;
    node.style.textAlign = fmt.align === 'both' ? 'justify' : fmt.align;
    node.style.textIndent = String(Math.min(90, Math.max(-15, fmt.firstLineIndentCm * 32))) + 'px';
    node.style.paddingRight = String(Math.min(90, Math.max(0, fmt.rightIndentCm * 32))) + 'px';
    node.style.lineHeight = String(
      Math.max(
        1.05,
        Math.min(3, spacing.rule === 'auto' ? spacing.multiplier : spacing.pt / (p.sizePt || 14)),
      ),
    );
    node.style.paddingBlock = [fmt.spaceBeforePt, fmt.spaceAfterPt]
      .map((pt) => String(Math.min(60, pt)) + 'pt')
      .join(' ');
  }
  if (p.font && /^[\p{L}0-9 -]+$/u.test(p.font)) node.style.fontFamily = '"' + p.font + '",serif';
  if (p.sizePt) node.style.fontSize = String(Math.max(12, Math.min(28, p.sizePt * 1.28))) + 'px';
  if (p.zone === 'title-page' && fmt)
    node.style.paddingLeft = String(Math.min(45, fmt.leftIndentCm * 6)) + '%';
  if (
    p.role === 'toc-entry' &&
    p.dotLeader &&
    p.text.includes('\t') &&
    !selected?.location.ranges?.length
  ) {
    const parts = p.text.split('\t');
    const number = parts.pop();
    node.classList.add('ed-toc');
    node.append(
      el('span', {}, parts.join(' ')),
      el('span', { class: 'ed-dots' }),
      el('span', {}, number),
    );
    return node;
  }
  if (p.bold || p.role.includes('heading')) node.style.fontWeight = '700';
  let end = 0;
  for (const [a, b] of after ? [] : (selected?.location.ranges ?? [])) {
    if (a < end) continue;
    node.append(p.text.slice(end, a), el('mark', {}, p.text.slice(a, b)));
    end = b;
  }
  node.append(p.text.slice(end));
  if (p.drawing) node.append(el('span', { class: 'muted' }, ' [Рисунок]'));
  if (!node.textContent) node.append(el('span', { class: 'muted' }, '¶'));
  return node;
}
interface Snapshot {
  report: Report;
  bytes: ArrayBuffer;
  map: MapParagraph[];
}
interface State extends Snapshot {
  completed: Finding[];
}
export function createEditor(
  initial: Snapshot,
  name: string,
  profile: Profile,
  change: (next: Snapshot) => void,
) {
  const root = el('section', { id: 'nk-edit', 'aria-label': 'Редактор документа' });
  const notice = box('notice');
  notice.setAttribute('role', 'status');
  let current: State = { ...initial, completed: [] };
  const history: State[] = [];
  let items = findings(current.report),
    pages = fragments(current.report);
  let filter = 0,
    selected = items[0],
    page = 0,
    onPage = false,
    busy = false;
  let choices: Set<string> | undefined;
  let preview: { report: Report; removed: number[] } | undefined;
  const filtered = () =>
    filter === 3
      ? current.completed
      : filter === 0
        ? items
        : items.filter((f) => auto(f) === (filter === 1));
  function select(f?: Finding) {
    selected = f;
    preview = undefined;
    const l = f?.location;
    const pos = pages.findIndex((chunk) =>
      chunk.some((p) =>
        l?.paragraphIndex
          ? p.index === l.paragraphIndex
          : l?.sectionIndex
            ? p.section === l.sectionIndex
            : l?.group && p.zone === l.group,
      ),
    );
    page = Math.max(0, pos);
  }
  function restore(next: State) {
    current = next;
    items = findings(next.report);
    pages = fragments(next.report);
    choices = undefined;
    onPage = false;
    if (filter === 3 || !filtered().length) filter = 0;
    select(filtered()[0]);
    change(next);
    render();
  }
  async function apply(batch: Finding[], test = false) {
    if (busy || !batch.length) return;
    busy = true;
    notice.textContent = test ? 'Готовим предпросмотр…' : 'Исправляем и проверяем копию…';
    root.inert = true;
    const scope: Record<string, number[]> = {};
    for (const f of batch) {
      if (f.ruleId === styleLink) scope[styleLink] = [];
      const i = indexOf(f);
      if (i !== undefined) (scope[f.ruleId] ??= []).push(i);
    }
    try {
      const response = await fix(current.bytes, profile, name, Object.keys(scope), scope);
      if (!root.isConnected) return;
      if (!response.ok) {
        notice.textContent = ru.fixFailed;
        return;
      }
      if (!Object.keys(response.applied).length) {
        notice.textContent = 'Это место нужно исправить вручную в Word.';
        return;
      }
      if (test) {
        preview = { report: response.report, removed: response.removed };
        notice.textContent = 'Предпросмотр одной правки. Файл пока не изменён.';
        render();
        return;
      }
      const removed = new Set(response.removed);
      const positions = new Map<number, number>();
      let n = 0;
      for (const p of current.report.preview)
        if (!removed.has(p.index)) positions.set(p.index, ++n);
      const remaining = new Set(
        findings(response.report).map((f) => f.ruleId + '/' + String(indexOf(f))),
      );
      const resolved = batch.filter(
        (f) =>
          !remaining.has(
            f.ruleId +
              '/' +
              String(
                f.location.paragraphIndex
                  ? positions.get(f.location.paragraphIndex)
                  : f.location.sectionIndex,
              ),
          ),
      );
      history.push(current);
      if (history.length > 5) history.shift();
      notice.textContent =
        'Копия проверена. Исправлено замечаний — ' +
        String(resolved.length) +
        '.' +
        (resolved.length < batch.length ? ' Проверьте оставшиеся места вручную.' : '') +
        (response.notes.includes('page-links')
          ? ' Word пересчитает номера страниц при открытии копии.'
          : response.notes.includes('check-pages')
            ? ' Проверьте номера страниц в Word. Не все заголовки удалось связать автоматически.'
            : '') +
        (response.notes.includes('numbered-empties') ? ' ' + ru.fixNumbered : '');
      restore({
        report: response.report,
        bytes: response.bytes,
        map: response.map,
        completed: [...current.completed, ...resolved],
      });
    } catch {
      notice.textContent = ru.fixFailed;
    } finally {
      busy = false;
      root.inert = false;
    }
  }
  function jump(i: number) {
    page = i;
    preview = undefined;
    notice.textContent = '';
    render();
  }
  function pager(i: number, total: number, label: string, go: (i: number) => void) {
    const arrow = (step: number) => {
      const b = button(
        '',
        '',
        () => {
          go(i + step);
        },
        step < 0 ? 'left' : 'right',
      );
      b.setAttribute('aria-label', (step < 0 ? 'Назад · ' : 'Далее · ') + label);
      b.disabled = i + step < 0 || i + step >= total;
      return b;
    };
    return box(
      'numbers',
      arrow(-1),
      label + ' ' + String(i + 1) + ' из ' + String(Math.max(total, 1)),
      arrow(1),
    );
  }

  function documentView() {
    const thumbs = box('thumbs');
    const start = Math.max(0, Math.min(page - 2, pages.length - 6));
    const marked = new Set(items.map((f) => f.location.paragraphIndex));
    for (let i = start; i < Math.min(start + 6, pages.length); i++) {
      const chunk = pages[i] ?? [];
      const b = button(
        String(i + 1),
        'thumb',
        () => {
          jump(i);
        },
        undefined,
        page === i,
      );
      b.setAttribute('aria-label', 'Фрагмент ' + String(i + 1));
      b.prepend(
        el(
          'span',
          { class: 'folio', 'aria-hidden': 'true' },
          ...chunk.slice(0, 7).map((p) => el('i', { class: marked.has(p.index) ? 'spot' : '' })),
        ),
      );
      thumbs.append(b);
    }
    const chunk = pages[page] ?? [];
    const f = filter === 3 ? undefined : selected;
    const active = f && chunk.some((p) => p.index === f.location.paragraphIndex);
    const show =
      f &&
      (active ||
        (!f.location.paragraphIndex &&
          (f.location.sectionIndex ? chunk[0]?.section === f.location.sectionIndex : page === 0)));
    const mode = box('mode');
    if (show && auto(f))
      mode.append(
        button(
          'Было',
          '',
          () => {
            jump(page);
          },
          undefined,
          !preview,
        ),
        button(
          'Будет',
          '',
          () => {
            void apply([f], true);
          },
          undefined,
          !!preview,
        ),
      );
    const body = box('bodytext');
    const hit = (node: HTMLElement) => {
      node.classList.add('hit');
      if (preview) node.classList.add('after');
      node.dataset.id = String(f ? items.indexOf(f) + 1 : '');
      body.append(node);
    };
    if (show && !active)
      hit(box('boxnote', preview ? (f.expected ?? 'Параметры раздела изменены') : f.message));
    const removed = new Set(preview?.removed);
    let table: HTMLTableElement | undefined;
    let row: HTMLTableRowElement | undefined;
    let rowNumber: number | undefined;
    for (const p of chunk) {
      const idx = p.index - 1 - (preview?.removed.filter((n) => n < p.index).length ?? 0);
      const next = preview?.report.preview[idx] ?? p;
      const node = removed.has(p.index)
        ? box('muted', 'Пустой абзац удалён')
        : paragraph(next, p.index === f?.location.paragraphIndex ? f : undefined, !!preview);
      if (next.passportCell) {
        const cell = next.passportCell;
        if (!table) {
          table = el('table', {
            class: cell.framed ? 'ed-grid framed' : 'ed-grid',
            'aria-label': 'Паспорт проекта',
          });
          if (f?.ruleId === 'layout-table' && active) {
            const wrap = box('ed-wrap', table);
            hit(wrap);
          } else body.append(table);
        }
        if (!row || rowNumber !== cell.row) {
          row = table.insertRow();
          rowNumber = cell.row;
        }
        const td = row.cells.item(cell.column) ?? row.insertCell();
        if (p.index === f?.location.paragraphIndex && f.ruleId !== 'layout-table') {
          node.classList.add('hit');
          node.dataset.id = String(items.indexOf(f) + 1);
        }
        td.append(node);
        continue;
      }
      if (next.breakBefore) body.append(box('muted', 'Начало новой страницы'));
      if (p.index === f?.location.paragraphIndex) hit(node);
      else body.append(node);
    }
    const paper = box(
      'ed-sheet',
      box(
        'running',
        el('span', {}, 'Предпросмотр текста'),
        chunk[0]?.approxPage
          ? '≈ стр. ' + String(chunk[0].approxPage)
          : 'Раздел ' + String(chunk[0]?.section ?? 1),
      ),
      body,
    );
    paper.tabIndex = 0;
    paper.setAttribute('aria-label', 'Текст документа');
    paper.setAttribute('role', 'region');
    const space = box(
      'space',
      box('ends', pager(page, pages.length, 'Фрагмент', jump), mode.childElementCount > 0 && mode),
      paper,
      box(
        'muted',
        icon('pin'),
        ' ',
        show ? location(f) : 'Разбивка на страницы в Word может отличаться.',
      ),
      button(
        'К проблемам',
        'back minor',
        () => {
          onPage = false;
          render();
        },
        'list',
      ),
    );
    return [thumbs, space];
  }
  function problem(f: Finding, i: number) {
    const done = filter === 3;
    const open = selected === f;
    const b = button('', 'issue', () => {
      select(f);
      notice.textContent = '';
      render();
      root.querySelector<HTMLButtonElement>('.selected .issue')?.focus({ preventScroll: true });
    });
    b.setAttribute('aria-expanded', String(open));
    b.append(
      el('span', { class: 'num' }, String(i + 1)),
      el('span', {}, title(f), el('small', {}, location(f))),
      el(
        'span',
        { class: 'kind ' + (done ? 'yes' : auto(f) ? '' : 'hand') },
        icon(done ? 'check' : auto(f) ? 'auto' : 'pen'),
        done ? 'Готово' : auto(f) ? 'Авто' : 'Вручную',
      ),
    );
    const entry = box('entry' + (open ? ' selected' : ''), b);
    if (open) {
      const info = RULE_TEXTS[f.ruleId];
      const details = box('details', el('p', {}, f.message));
      if (done) details.append(box('yes', 'Исправлено в копии. Указано место до правки.'));
      else {
        details.append(
          box(
            'row',
            auto(f) &&
              button('Исправить', 'primary', () => {
                void apply([f]);
              }),
            (indexOf(f) !== undefined || f.ruleId === 'ST-01' || !!f.location.group) &&
              button(
                'В тексте',
                'minor',
                () => {
                  onPage = true;
                  select(f);
                  render();
                  root.querySelector<HTMLElement>('.ed-sheet')?.focus();
                },
                'pin',
              ),
          ),
        );
        if (info?.howToFixWord)
          details.append(
            el(
              'details',
              { class: 'method' },
              el('summary', {}, 'Как исправить в Word'),
              el('p', {}, info.howToFixWord),
            ),
          );
      }
      entry.append(details);
    }
    return entry;
  }
  function render() {
    const automatic = items.filter(auto),
      manual = items.length - automatic.length;
    const actions = box('row');
    if (history.length) {
      actions.append(
        button(
          'Отменить',
          'minor',
          () => {
            const last = history.pop();
            if (last) {
              notice.textContent = 'Последняя правка отменена.';
              restore(last);
            }
          },
          'undo',
        ),
        button(
          'Скачать копию',
          'primary',
          () => {
            downloadFile(
              ru.fixedName(name),
              current.bytes,
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            );
          },
          'file',
        ),
      );
    }
    if (automatic.length && !choices)
      actions.append(
        button(
          'Автокоррекция · ' + String(automatic.length),
          'primary',
          () => {
            choices = new Set(automatic.map((f) => f.ruleId));
            preview = undefined;
            notice.textContent = '';
            onPage = false;
            render();
          },
          'auto',
        ),
      );
    const toolbar = box(
      'ed-tools',
      box(
        '',
        el(
          'h2',
          { class: 'headline' },
          items.length ? 'Замечаний в работе — ' + String(items.length) : 'Замечаний нет',
        ),
        box(
          'counts',
          'Автоматически — ' + String(automatic.length) + ' · Вручную — ' + String(manual),
        ),
      ),
      actions,
    );
    const mobile = box(
      'mobile',
      ...['Проблемы', 'Документ'].map((label, i) =>
        button(
          label,
          '',
          () => {
            onPage = !!i;
            render();
          },
          i ? 'file' : 'list',
          !!i === onPage,
        ),
      ),
    );
    const side = box('side');
    if (choices) {
      const chosen = choices;
      const batch = () => automatic.filter((f) => chosen.has(f.ruleId));
      const submit = button('', 'primary', () => {
        void apply(batch());
      });
      const update = () => {
        submit.textContent = 'Применить · ' + String(batch().length);
        submit.disabled = !chosen.size;
      };
      update();
      side.append(
        el('h2', {}, 'Автокоррекция'),
        box('boxnote', 'Выберите, что исправить во всей работе. Оригинал останется без изменений.'),
        box(
          'row',
          submit,
          button('Отмена', 'minor', () => {
            choices = undefined;
            render();
          }),
        ),
      );
      for (const id of new Set(automatic.map((f) => f.ruleId))) {
        const input = el('input', { type: 'checkbox' });
        input.checked = chosen.has(id);
        input.onchange = () => {
          if (input.checked) chosen.add(id);
          else chosen.delete(id);
          update();
        };
        side.append(
          el(
            'label',
            { class: 'pick' },
            input,
            (id === styleLink ? styleTitle : (layoutLabels[id] ?? RULE_TEXTS[id]?.title ?? id)) +
              ' · ' +
              String(automatic.filter((f) => f.ruleId === id).length),
          ),
        );
      }
    } else {
      side.append(
        box(
          'ends',
          el('h2', {}, 'Проблемы в работе'),
          box('muted', 'Исправлено — ' + String(current.completed.length)),
        ),
      );
      const counts = [items.length, automatic.length, manual, current.completed.length];
      side.append(
        box(
          'filters',
          ...['Все', 'Авто', 'Вручную', 'Готово'].map((label, i) =>
            button(
              label + ' ' + String(counts[i]),
              '',
              () => {
                filter = i;
                select(filtered()[0]);
                notice.textContent = '';
                render();
                root
                  .querySelector<HTMLButtonElement>('.filters [aria-pressed=true]')
                  ?.focus({ preventScroll: true });
              },
              undefined,
              i === filter,
            ),
          ),
        ),
      );
      const list = filtered(),
        offset = Math.max(0, Math.floor((selected ? list.indexOf(selected) : 0) / 6) * 6);
      if (list.length > 6)
        side.append(
          pager(offset / 6, Math.ceil(list.length / 6), 'Список', (i) => {
            select(list[i * 6]);
            notice.textContent = '';
            render();
          }),
        );
      if (!list.length)
        side.append(
          box(
            'boxnote',
            filter === 3
              ? 'Здесь появятся исправленные замечания.'
              : 'В этом списке нет замечаний.',
          ),
        );
      for (const f of list.slice(offset, offset + 6))
        side.append(problem(f, (filter === 3 ? list : items).indexOf(f)));
    }
    root.replaceChildren(
      toolbar,
      notice,
      mobile,
      box('shell' + (onPage ? ' on-page' : ''), ...documentView(), side),
      box(
        'ends controls',
        box('muted', 'Файл обрабатывается на этом устройстве'),
        button('Подробный отчёт ↓', 'minor', () =>
          document.getElementById('report-title')?.focus(),
        ),
      ),
    );
    requestAnimationFrame(() => {
      const paper = root.querySelector<HTMLElement>('.ed-sheet'),
        target = paper?.querySelector<HTMLElement>('.hit');
      if (paper && target)
        paper.scrollTop =
          target.getBoundingClientRect().top - paper.getBoundingClientRect().top - 110;
    });
  }
  select(selected);
  render();
  return root;
}
