# mindmap.lab.proto-2

Строгий минималистичный редактор карт мыслей: React 19 + TypeScript + Vite + Tailwind 4 + Zustand.
Работает полностью в браузере, данные — в `localStorage`, сборка — один самодостаточный `index.html`
(через `vite-plugin-singlefile`), который можно открыть с диска. Интерфейс адаптивен — от телефона
до широкого монитора, с полноценной поддержкой сенсорного ввода.

Смотрите также: [`ROADMAP.md`](ROADMAP.md) (куда движется проект),
[`CHANGELOG.md`](CHANGELOG.md) (что изменилось), [`AGENTS.md`](AGENTS.md)
(руководство для тех, кто правит код — человек или агент),
[`docs/analysis.md`](docs/analysis.md) (детальный разбор архитектуры).

## Быстрый старт

```bash
npm ci
npm run dev        # http://localhost:5173
npm test           # vitest: модель, форматы, стор
npm run build      # типы + тесты + сборка dist/index.html (single file)
npm run preview
npm run typecheck  # только проверка типов
```

## Возможности

- Дерево с тремя раскладками (вправо / в обе стороны / вниз), авто-перенос текста по реальным метрикам шрифта.
- Правка «на холсте»: Tab / Enter / F2 / набор с клавиатуры, IME-safe.
- Сворачивание веток с числом скрытых узлов, несколько выделений, рамка выделения, перетаскивание веток.
- Связи между произвольными узлами (пунктир со стрелкой), цвет ветки, формы, задачи (todo / done).
- Палитра команд (`Ctrl/⌘+K`) и поиск по узлам (`Ctrl/⌘+F`) в одном компоненте.
- Undo / redo с ограниченным стеком, автосохранение в `localStorage`.
- Экспорт: PNG, SVG, JSON, Markdown, OPML, текстовый список; импорт: JSON, OPML, Markdown, отступы табами.
- Миникарта, инспектор, светлая / тёмная тема.
- Мобильный и сенсорный интерфейс: pinch-zoom, панорама пальцем, панели карт/инспектора выезжают
  поверх холста на узких экранах, нижняя панель действий (`MobileDock`) в зоне большого пальца,
  крупные цели нажатия на любом устройстве с неточным указателем (`@media (pointer: coarse)`).

## Горячие клавиши

Полный список — клавиша `?` или `F1` в приложении.

## Карта кода

```
src/
  store/                — состояние (Zustand), собрано из слайсов — см. AGENTS.md за подробностями
    index.ts              — сборка слайсов + подключение автосохранения
    types.ts               — State и типы слайсов
    helpers.ts, persistence.ts — apply()/история, загрузка и сохранение в localStorage
    docsSlice, historySlice, selectionSlice, editingSlice,
    linksSlice, clipboardSlice, viewSlice, uiSlice — по файлу на домен состояния
  lib/model.ts          — типы, чистые операции над деревом, sanitizeDoc для недоверенных данных
  lib/layout.ts         — измерение текста (canvas), укладка дерева, геометрия рёбер, LayoutCache
  lib/formats.ts        — сериализация и разбор (outline / Markdown / OPML)
  lib/io.tsx            — импорт/экспорт файлов, растеризация SVG→PNG, fit/zoom
  lib/commands.ts       — реестр команд для палитры и справки
  lib/theme.ts, view.ts — палитра, шрифты, преобразования вида
  components/           — Canvas (жесты), MapGraphic (SVG), панели (Toolbar/Sidebar/Inspector/
                          StatusBar/MobileDock), палитра, справка
  hooks/useGlobal.ts    — глобальные горячие клавиши и буфер обмена / drag&drop файлов
tests/
  model.test.ts         — обход/правки дерева, sanitizeDoc на недоверенных данных
  formats.test.ts       — outline / Markdown / OPML: сериализация и разбор
  store.test.ts         — правка, undo/redo, связи, autosave и переполнение хранилища
  layout.test.ts        — раскладка дерева, LayoutCache (переиспользование геометрии при наборе текста)
```

Тесты не зависят от DOM-рендера: проверяется логика (`vitest` + `jsdom` только ради `DOMParser`
в разборе OPML и стаба canvas-измерения текста в `layout.test.ts`). Заготовка CI (типы + тесты + сборка
на каждый PR) лежит в `.github/workflows-updates/ci.yml` — GitHub не запускает файлы из этой папки,
только из `.github/workflows/`. Токен, которым пушится эта ветка, не имеет права `workflows`, поэтому
сам агент не может положить файл туда напрямую; перенесите вручную:

```bash
mkdir -p .github/workflows
cp .github/workflows-updates/ci.yml .github/workflows/ci.yml
git add .github/workflows/ci.yml && git commit -m "ci: включить workflow" && git push
```

Дальнейшие правки CI в этой ветке будут попадать в `.github/workflows-updates/ci.yml` — перенос в
`.github/workflows/` повторяйте вручную тем же способом.

Ключевая идея: модель иммутабельна, `Doc` — обычный JSON, любая правка идёт через
чистые функции из `lib/model.ts` и один `apply()` в сторе, поэтому undo/redo и
восстановление из файла работают без спецкода.

## Ограничения

- Данные не синхронизируются: хранилище — только текущий браузер (сделайте резервную копию JSON).
- Лимит `localStorage` ~5 МБ; при переполнении приложение предупредит, старые карты лучше удалить.
- Для сборки нужен Node.js 20+.
