# AGENTS.md

Руководство для тех, кто правит этот код — человек или ИИ-агент. Короткая
версия: прочитай раздел «Правила, которые нельзя нарушать», остальное —
справочник по месту.

## Что это за проект

Редактор карт мыслей в браузере: React 19 + TypeScript (`strict`) + Vite +
Tailwind 4 + Zustand 5, собирается в один файл `dist/index.html`
(`vite-plugin-singlefile`), данные живут в `localStorage`. Подробный разбор
архитектуры — [`docs/analysis.md`](docs/analysis.md), план развития —
[`ROADMAP.md`](ROADMAP.md), история изменений — [`CHANGELOG.md`](CHANGELOG.md).

## Правила, которые нельзя нарушать

1. **`Doc` иммутабелен.** Любая правка документа — новая функция в
   `src/lib/model.ts`, возвращающая новый объект, вызванная через `apply()`
   в одном из слайсов стора (`src/store/*Slice.ts`). Никогда не мутируй
   `doc.nodes[id]` на месте — сломаешь undo/redo и React-рендер.
2. **`sanitizeDoc` — единственная граница доверия.** Любые данные снаружи
   (импорт файла, `localStorage`) проходят через `sanitizeDoc(raw: unknown)`
   в `lib/model.ts` прежде, чем попасть в стор. Не добавляй вторые пути
   загрузки документа в обход неё.
3. **Без `any`.** Проект собирается с `strict: true`; недоверенные данные —
   `unknown` + type guard (см. `isRecord` в `lib/model.ts`), а не `any`
   или `eslint-disable`.
4. **Публичные строки интерфейса — на русском.** Это сознательный выбор
   текущего продукта (см. `ROADMAP.md`, i18n — не ближайший приоритет).
   Комментарии в коде — тоже на русском, по текущей конвенции репозитория.
5. **Любое изменение в `lib/*.ts` или в `store/*` сопровождается тестом**
   в `tests/`. Это чистые функции/слайсы — тестировать их дешевле, чем
   потом вручную проверять каждый сценарий руками.
6. **Перед коммитом:** `npm run typecheck && npm run lint && npm run build`
   должны быть зелёными. `npm run build` сам прогоняет тайпчек и тесты —
   если он прошёл и `lint` молчит, можно коммитить. Стиль (отступы, кавычки,
   точки с запятой) закреплён `prettier` — `npm run format` приводит файл
   к единому виду перед коммитом, `npm run format:check` проверяет без правки
   (так и запускается в CI).
7. **`.github/workflows/*.yml` не трогать напрямую**, если у тебя нет прав
   `workflows` на токене — GitHub отклонит пуш. Правь
   `.github/workflows-updates/ci.yml` (та же заготовка, другой путь,
   команда переноса — в README).

## Структура репозитория

```
src/
  main.tsx, App.tsx       — точка входа, сборка layout + панелей
  vite-env.d.ts            — /// <reference types="vite/client" /> (нужен для
                              импортов вида *.worker.ts?worker&inline, см. ниже)
  store/                  — состояние (zustand), один стор из слайсов:
    index.ts              — сборка слайсов + автосохранение
    types.ts              — State и типы слайсов (читать первым)
    helpers.ts             — cur()/apply()/fixSel()/fixBranchFocus()/notify(), общие для слайсов
    persistence.ts         — load/save в localStorage, миграция через sanitizeDoc
    docsSlice.ts            — список карт: создать/открыть/удалить/дублировать/импорт
    historySlice.ts         — undo/redo
    selectionSlice.ts       — выбор узлов/связей
    editingSlice.ts         — CRUD узлов, drag&drop, режим раскладки дерева
    linksSlice.ts           — произвольные связи между узлами
    clipboardSlice.ts       — copy/cut/paste как outline-текст
    viewSlice.ts            — камера холста (pan/zoom/flyTo)
    uiSlice.ts              — настройки интерфейса, палитра, справка, тосты, контекстное меню,
                              фокус-режим (branchFocus/enterBranchFocus/exitBranchFocus)
  lib/
    model.ts               — типы Doc/MNode, чистые операции над деревом, sanitizeDoc,
                              focusBranch (набор id для фокус-режима)
    layout.ts               — измерение текста, раскладка дерева, геометрия рёбер, LayoutCache,
                              measureNodeGeom/sharedLayoutCache (переиспользуются воркером ниже)
    layout.worker.ts         — тот же measureNodeGeom на OffscreenCanvas, вне главного потока
    layoutWorkerClient.ts     — создаёт layout.worker.ts (?worker&inline), warmLayoutCacheAsync
    formats.ts               — outline / Markdown / OPML: сериализация и разбор
    io.tsx                    — импорт/экспорт файлов, растеризация SVG→PNG
    commands.ts               — реестр команд для палитры (Ctrl/⌘+K) и справки
    contextMenu.ts            — buildContextMenu(target): пункты контекстного меню по контексту
    schema.ts                 — версия формата localStorage, runMigrations/MIGRATIONS
    a11y.ts                   — focusablesIn/trapTabKey для фокус-ловушек диалогов;
                                 rovingNodeId/shouldSyncTreeFocus/isTreeNodeElement
                                 для roving tabindex по дереву узлов (см. Canvas.tsx)
    gestures.ts               — detectSwipe: отличить свайп от неточного drag пальцем
    search.ts                 — searchNodes: поиск узлов по тексту/заметке сразу по всем картам
    theme.ts, view.ts         — палитра цветов, шрифты, преобразования камеры
  components/              — UI: Canvas (жесты/рендер), MapGraphic (SVG узлов),
                              Toolbar/Sidebar/Inspector/StatusBar/MobileDock (панели),
                              Palette/Help/ContextMenu/ConfirmDialog (модалки),
                              ui.tsx (Btn/Seg/Section), Icon.tsx (обёртка над
                              lucide-react — см. ниже)
  hooks/
    useGlobal.ts             — глобальные хоткеи, буфер обмена, drag&drop файлов
    useFocusTrap.ts          — фокус-ловушка для модальных диалогов/меню (см. lib/a11y.ts)
    useArmedConfirm.ts       — «вооружаемая» кнопка-подтверждение для деструктивных
                                действий с анкером в UI (без модалки); для действий
                                без анкера см. ConfirmDialog/requestConfirm ниже
tests/                     — vitest; см. «Тесты» ниже
docs/analysis.md           — разбор архитектуры и история решений (обновляется, не статика)
.github/workflows-updates/ — заготовки CI (см. правило 7 выше)
```

## Как запустить

```bash
npm ci
npm run dev          # http://localhost:5173, HMR
npm test             # vitest run — быстрее, чем build
npm run test:watch   # vitest в watch-режиме при правке lib/*
npm run typecheck    # tsc --noEmit отдельно от тестов
npm run lint         # eslint . (flat config, eslint.config.js)
npm run format       # prettier --write . — привести стиль к единому виду
npm run format:check # prettier --check . — без правки (так и в CI)
npm run build        # typecheck + test + vite build → dist/index.html
npm run preview      # собранный dist локально
```

Node.js 20+ (см. `engines` в `package.json`; CI использует 22).

## Визуальная проверка в настоящем браузере

`vitest`/`jsdom` не рендерят реальный layout/CSS/шрифты — для визуальной
проверки (скриншот страницы, реальный рендер canvas-раскладки, проверка
тем/адаптивной вёрстки) нужен настоящий браузерный движок. В песочнице нет
системного Chrome и нет `sudo`/apt для установки системных библиотек
(`libnss3`, `libatk*` и т. п.), поэтому обычный
`npx playwright install --with-deps chromium` здесь не сработает. Рабочий
способ — пакет [`@sparticuz/chromium`](https://github.com/Sparticuz/chromium):
он несёт сам бинарник Chromium (`headless_shell`) **и** архив совместимых
библиотек Amazon Linux 2023, которые распаковывает сам, без обращения к
системному пакетному менеджеру — то есть реально «все библиотеки в
комплекте». Пакет определяет, что он в Lambda, по переменным окружения
`AWS_EXECUTION_ENV`/`AWS_LAMBDA_FUNCTION_NAME` — вне Lambda их нужно
подставить вручную, иначе он попытается взять системные библиотеки и
упадёт с `error while loading shared libraries: libnspr4.so`. Проверено в
этой песочнице (Debian 12) — работает:

```bash
npm install --no-save @sparticuz/chromium puppeteer-core
```

```js
// shot.mjs
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({
  args: chromium.args,
  executablePath: await chromium.executablePath(),
  headless: 'shell',
  defaultViewport: { width: 1280, height: 800 },
});
const page = await browser.newPage();
await page.goto(process.argv[2], { waitUntil: 'networkidle0' });
await page.screenshot({ path: process.argv[3], fullPage: true });
await browser.close();
```

```bash
# раздать dist (или npm run dev) на каком-то порту, затем:
AWS_EXECUTION_ENV=AWS_Lambda_nodejs22.x AWS_LAMBDA_FUNCTION_NAME=shot \
  node shot.mjs http://localhost:8731/index.html shot.png
```

Без двух переменных окружения в начале команды бинарник не найдёт свои же
библиотеки — это не опечатка, а то, как пакет решает, распаковывать ли
`al2023.tar.br`. Значения переменных произвольные, важно само их наличие.

Нюансы:

- Это `headless_shell` (сборка без GUI, только headless) — подходит для
  скриншотов/автоматизации, не для интерактивного просмотра глазами внутри
  песочницы; смотреть результат — через `read_file` на сохранённый
  `.png`/`.jpg`.
- Из шрифтов внутри пакета есть только Open Sans (латиница, греческий,
  кириллица) — кириллический текст интерфейса рендерится нормально, но
  иконки/символы вне этого набора (например decorative glyphs) могут выйти
  пустыми; это ограничение шрифтов скриншот-окружения, не баг приложения —
  не путать одно с другим при разборе скриншота.
- Не добавляй `@sparticuz/chromium`/`puppeteer-core` в `package.json` —
  ставь разово (`--no-save`) для конкретной проверки и убирай за собой;
  приложению в рантайме и CI они не нужны, это только инструмент агента/
  разработчика для ручной визуальной проверки.
- Для проверки сенсорных жестов (см. `lib/gestures.ts`) `page.touchscreen`
  из `puppeteer-core` умеет только `tap()`; для «долгого» синтетического
  свайпа (несколько точек, контроль таймингов) нужен CDP напрямую —
  `page.createCDPSession()` + `Input.dispatchTouchEvent` с
  `type: 'touchStart' | 'touchMove' | 'touchEnd'`. Это реальные тач-события
  с точки зрения браузера (не просто `el.dispatchEvent(new PointerEvent(...))`
  из `page.evaluate` — тот способ не включается в активные указатели Chrome,
  `setPointerCapture` на них кидает исключение), поэтому `Canvas.tsx`
  реагирует на них так же, как на палец на настоящем устройстве.

## Тесты

`vitest` + `jsdom`. Файлы — `tests/*.test.ts`, конфиг — `vitest.config.ts`.

- `model.test.ts` — обход/правка дерева, `sanitizeDoc` на недоверенных данных.
- `formats.test.ts` — outline / Markdown / OPML.
- `store.test.ts` — стор целиком через `useStore` (после рефакторинга на
  слайсы работает без изменений — тестируется публичное поведение, не
  внутренняя структура файлов); включает `requestConfirm`/`resolveConfirm`
  (`ConfirmState` в `uiSlice.ts`).
- `layout.test.ts` — раскладка и `LayoutCache`. `jsdom` не реализует 2D
  canvas (`getContext('2d')` возвращает `null`), поэтому файл подменяет
  `HTMLCanvasElement.prototype.getContext` детерминированным стабом
  (`measureText` ~ длина строки) через `vi.spyOn` в `beforeAll` — если
  пишешь новый тест на `layout.ts`, скопируй этот паттерн.
- `contextMenu.test.ts` — `buildContextMenu(target)`: какие пункты видны в
  каком контексте (узел/группа/связь/холст), а не рендер компонента.
- `a11y.test.ts` — `focusablesIn`/`trapTabKey` (`lib/a11y.ts`) на реальных
  DOM-узлах jsdom; видимость элементов проверяется через `getComputedStyle`
  (`display`/`visibility`), не `getClientRects` — геометрия в jsdom не
  считается, тест на ней всегда вернул бы пустой список. Плюс
  `rovingNodeId`/`shouldSyncTreeFocus`/`isTreeNodeElement` — какой узел
  получает `tabIndex=0` (текущий фокус карты, иначе корень) и когда можно
  переносить туда реальный DOM-фокус (не во время редактирования текста/
  открытого диалога).
- `schema.test.ts` — `runMigrations`/`migrate` (`lib/schema.ts`): версии без
  поля `schema`, уже-текущая версия, версия новее кода, нет шага для версии.
- `gestures.test.ts` — `detectSwipe` (`lib/gestures.ts`): пороги дистанции/
  скорости/длительности и преобладания горизонтали над вертикалью, которые
  отличают свайп от неточного перетаскивания узла пальцем; поведение в
  реальном `Canvas.tsx` (что свайп влево/вправо на самом деле удаляет/
  сворачивает узел) проверено отдельно вручную через `@sparticuz/chromium` +
  синтетический touch-ввод по CDP (см. «Визуальная проверка» выше) — здесь
  тестируется только сама функция принятия решения.
- `search.test.ts` — `searchNodes` (`lib/search.ts`): активная карта имеет
  приоритет и пустой запрос не выходит за её пределы, расширение на другие
  карты только когда есть реальный запрос, `mapHint`/`pathHint` не дублируют
  друг друга для узлов первого уровня. Карты для теста собраны через
  реальные действия стора (`newDoc`/`addChild`/`commitEdit`), а не вручную
  собранным `Doc` — тот же приём, что в `contextMenu.test.ts`.
- Фокус-режим («показать только эту ветку»): `focusBranch` покрыт в
  `model.test.ts` (набор = предки + потомки, соседняя ветка не попадает;
  запуск от корня даёт весь документ). Поведение стора — в `store.test.ts`
  (`enterBranchFocus`/`exitBranchFocus`, уведомление без выбранного узла,
  автосброс `branchFocus` при удалении узла-цели, при undo за пределы его
  существования и при переключении карты). Пункт контекстного меню (вкл/
  выкл с галочкой, пункт «Показать всю карту» на холсте только когда режим
  активен) — в `contextMenu.test.ts`. Визуальный эффект (затемнение чужих
  веток, индикатор в статус-баре, все три способа выхода — `Alt+F`/`Escape`/
  клик по холсту) проверен отдельно вручную через `@sparticuz/chromium` (см.
  «Визуальная проверка» выше) — тесты выше проверяют только данные/состояние,
  не сам SVG-рендер.
- Воркер для раскладки (`layout.worker.ts`/`layoutWorkerClient.ts`):
  `layout.test.ts` проверяет, что `measureNodeGeom`/`collectGeomInputs` дают
  геометрию, бит-в-бит совпадающую с тем, что сам `computeLayout` положил бы
  в `LayoutCache` (иначе прогрев воровал бы время, а не экономил — кеш
  просто не совпал бы по ключу и всё равно пересчитался бы). `tests/
layoutWorkerClient.test.ts` — `warmLayoutCacheAsync` в его синхронном
  запасном пути (в jsdom нет `Worker`, см. AGENTS.md). Сам факт, что
  `layout.worker.ts` действительно запускается отдельным потоком и не
  блокирует интерфейс при импорте большой карты, проверен вручную через
  `@sparticuz/chromium` (`page.workers()`), не в vitest.

Правило: добавляешь функцию в `lib/*` или метод в `store/*Slice.ts` — рядом
добавляешь тест. Баг нашёлся в проде — сначала тест, который его
воспроизводит, потом фикс.

## Архитектурные решения, которые стоит знать перед правкой

- **`apply(next, opts)`** (`store/helpers.ts`) — единственная точка, через
  которую документ попадает в историю undo/redo. `opts.silent` — изменение
  без записи в историю (например, `reveal()` при раскрытии пути к узлу).
  `opts.base` — на случай, когда предыдущая версия для истории не текущий
  документ в сторе, а снимок до начала правки (например, `commitEdit`).
- **`LayoutCache`** (`lib/layout.ts`) — при редактировании текста узла
  `computeLayout` вызывается на каждое нажатие клавиши; кеш переиспользует
  геометрию узлов, чьи входные данные (глубина/текст/флаги) не изменились.
  `sharedLayoutCache` — один такой кеш на всё приложение (модульный
  синглтон, не `useRef`): `App.tsx` использует его для рендера, а
  `lib/io.tsx` прогревает его же через воркер при импорте большой карты
  _до_ того, как она попадёт в стор (иначе прогревать было бы нечего —
  `useRef` живёт только внутри компонента). Если добавляешь ещё один вызов
  `computeLayout` в хот-пути рендера (не разовый экспорт), используй тот же
  `sharedLayoutCache`, а не свой — иначе прогрев воркером не будет виден.
- **`layout.worker.ts` + `layoutWorkerClient.ts`** — перенос измерения текста
  (`measureNodeGeom`) на `OffscreenCanvas` вне главного потока, см.
  ROADMAP/CHANGELOG. Два нюанса, которые стоит знать перед правкой:
  - Создаётся через `import X from './layout.worker.ts?worker&inline'`
    (суффикс `?worker&inline` — встроенная функциональность Vite, типы для
    него в `vite/client.d.ts`, отсюда `src/vite-env.d.ts`). `&inline` здесь
    обязателен, а не косметика: обычный `?worker` эмитит отдельный файл
    чанка, который `vite-plugin-singlefile` не умеет встроить в единый
    `dist/index.html` — получилась бы сборка с висячей ссылкой на
    несуществующий файл. `&inline` вместо этого кладёт код воркера в сам
    бандл строкой и создаёт `Worker` из `Blob`/`ObjectURL` в рантайме —
    проверено (`npm run build` → `dist/` содержит только один `index.html`).
  - Проект не грузит шрифты через `@font-face`/Google Fonts (`FONT_NODE` —
    только системный стек: `ui-sans-serif`/`system-ui`/`-apple-system`/…),
    поэтому `OffscreenCanvas` в воркере резолвит тот же шрифт, что и canvas
    в окне, без рассинхронизации. **Если в проект когда-нибудь добавят
    кастомный веб-шрифт** — его надо будет явно зарегистрировать и в воркере
    (`self.fonts.add(new FontFace(...))`), иначе прогретая геометрия будет
    чуть отличаться от того, что реально нарисует главный поток.
- **Сенсорный ввод — через `@custom-variant coarse`** (`src/index.css`,
  `@media (pointer: coarse)`), не через ширину экрана: ноутбук с тачскрином
  должен получать обычные (не увеличенные) кнопки мышью. Ширина экрана
  (`lg:` и т. п.) управляет только раскладкой панелей (встроены vs
  выезжают поверх), не размером элементов.
- **`Icon.tsx` — обёртка над `lucide-react`**, не вызывай отдельные иконки
  lucide (`<Search />` и т. п.) напрямую в компонентах. Всё приложение
  обращается к иконкам только через `<Icon name="..." size={...} />` и тип
  `IconName` из `components/Icon.tsx`; сама карта «имя → компонент lucide»
  (`ICONS`) — единственное место, которое знает про конкретные lucide-иконки.
  Так имена вроде `focus`/`trash`/`link` остаются стабильным доменным
  словарём (их используют `lib/contextMenu.ts`, `MobileDock.tsx` как строки),
  а подобранную под иконку можно поменять в одном месте, не трогая вызовы.
  Добавляя новое имя — импортируй конкретный компонент из `lucide-react`
  (не `import * as Icons`, чтобы тройное дерево Vite вырезало неиспользуемые
  SVG; весь набор lucide — тысячи иконок, но в `dist/index.html` после
  сборки должны остаться только реально импортированные).
- **`eslint.config.js` намеренно не включает весь `eslint-plugin-react-hooks`
  `configs.recommended`** — только классические `rules-of-hooks`/
  `exhaustive-deps`. С v7 туда добавлены проверки для React Compiler
  (`react-hooks/refs`, `react-hooks/set-state-in-effect`), которые ругаются на
  намеренные паттерны проекта (ref с «последним» значением в `Canvas.tsx`/
  `App.tsx` для обработчиков указателя без лишних ре-рендеров, синхронизация
  локального состояния формы с пропом в `Inspector.tsx`). Не включай их
  обратно без переписывания этих мест — переписывание ради линтера рискует
  регрессией в hot path рендера холста.
- **Zustand-слайсы видят друг друга через `get()`.** Метод одного слайса
  может вызвать `get().commitEdit()`/`get().notify()`, даже если они
  определены в другом файле — это нормально и так задумано (см.
  `store/types.ts`, комментарий к `State`). Не пытайся изолировать слайсы
  друг от друга сильнее, чем сейчас: `Doc` один на весь стор, и большинство
  операций логически пересекаются (правка документа почти всегда трогает
  выбор/историю).

## Коммиты и PR

- Сообщения коммитов — `тип: короткое описание на русском`
  (`feat`/`fix`/`perf`/`refactor`/`test`/`docs`/`chore`/`ci`), при
  необходимости — тело с деталями и числами (см. `git log` для примеров
  стиля в этом репозитории).
- Пользовательские изменения (не внутренний рефакторинг) — строчка в
  `CHANGELOG.md`, раздел `[Unreleased]`, категория Added/Changed/Fixed по
  Keep a Changelog.
- Перед PR: `npm run build` зелёный, `git status` чистый (никаких `dist/`,
  временных бенчмарк-скриптов и т. п. — `.gitignore` уже покрывает
  стандартные случаи).
