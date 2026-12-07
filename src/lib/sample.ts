import { type Doc, type Tree, docFromTrees } from './model';

const t = (text: string, children: Tree[] = [], extra: Partial<Tree> = {}): Tree => ({
  text,
  children,
  ...extra,
});

export function sampleDoc(): Doc {
  const doc = docFromTrees([
    t('Mindmap', [
      t('Узлы', [
        t('Tab — дочерний узел'),
        t('Enter — соседний узел'),
        t('F2 или двойной клик — правка'),
        t('Просто печатайте — заменить текст'),
        t('Delete — удалить ветку'),
      ]),
      t('Навигация', [
        t('Стрелки — переход между узлами'),
        t('Колесо — масштаб'),
        t('Перетаскивание фона — панорама'),
        t('Ctrl+0 — вписать в экран'),
      ]),
      t('Структура', [
        t('Перетащите узел на другой — перенос ветки'),
        t('Alt+↑ ↓ — порядок среди соседних'),
        t('Alt+← → — уровень вложенности'),
        t('Space — свернуть / развернуть'),
        t('Ctrl+L — связь между узлами'),
      ]),
      t('Данные', [
        t('Ctrl+K — все команды'),
        t('Автосохранение в браузере'),
        t('Экспорт: PNG, SVG, JSON, Markdown, OPML'),
        t('Импорт: JSON, OPML, Markdown, текст'),
      ]),
      t('Задачи', [
        t('Ctrl+Enter — отметка выполнения', [], { task: 'done' }),
        t('Заметки хранятся в инспекторе', [], { task: 'todo', note: 'Инспектор: Alt+2' }),
      ]),
    ]),
  ]);
  return doc;
}
