import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { depthOf, descendants, maxDepth, titleOf, type Shape, type Task } from '../lib/model';
import { PALETTE, THEMES, colorOf } from '../lib/theme';
import { exportAs } from '../lib/io';
import { cn } from '../utils/cn';
import { Icon } from './Icon';
import { Btn, Section, Seg } from './ui';

function Field({
  value,
  onCommit,
  placeholder,
  rows = 3,
  required,
}: {
  value: string;
  onCommit: (v: string) => void;
  placeholder?: string;
  rows?: number;
  required?: boolean;
}) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const commit = () => {
    if (v === value) return;
    if (required && !v.trim()) return setV(value);
    onCommit(v);
  };
  return (
    <textarea
      value={v}
      rows={rows}
      placeholder={placeholder}
      spellCheck={false}
      onChange={(e) => setV(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') {
          setV(value);
          (e.target as HTMLTextAreaElement).blur();
        } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) (e.target as HTMLTextAreaElement).blur();
      }}
      className="block w-full resize-none border border-line bg-paper p-2 text-xs leading-relaxed text-ink outline-none placeholder:text-mute focus:border-ink"
    />
  );
}

const SHAPES: { value: Shape; label: string; title: string }[] = [
  { value: 'auto', label: 'авто', title: 'Зависит от уровня' },
  { value: 'none', label: '—', title: 'Без рамки' },
  { value: 'line', label: '_', title: 'Подчёркивание' },
  { value: 'box', label: '□', title: 'Рамка' },
  { value: 'fill', label: '■', title: 'Заливка' },
];

export function Inspector() {
  const doc = useStore((s) => s.docs[s.activeId]);
  const sel = useStore((s) => s.sel);
  const focus = useStore((s) => s.focus);
  const selLink = useStore((s) => s.selLink);
  const settings = useStore((s) => s.settings);
  const st = useStore.getState();
  const th = THEMES[settings.theme];

  const node = focus ? doc.nodes[focus] : undefined;
  const link = selLink ? doc.links.find((l) => l.id === selLink) : undefined;

  return (
    <aside
      className={cn(
        // На узком экране — выезжающая панель поверх холста (см. бэкдроп в App.tsx),
        // на широком — обычная колонка справа, как раньше.
        'fixed inset-y-0 right-0 z-40 flex w-72 flex-col overflow-y-auto border-l border-line bg-paper shadow-2xl',
        'lg:static lg:z-auto lg:w-64 lg:shrink-0 lg:shadow-none',
      )}
    >
      <div className="flex h-9 coarse:h-12 shrink-0 items-center justify-between border-b border-line pr-1 pl-3 text-[10px] tracking-[0.16em] text-mute uppercase [padding-top:env(safe-area-inset-top)]">
        <span>
          {node
            ? sel.length > 1
              ? `Выбрано: ${sel.length}`
              : `Узел · уровень ${depthOf(doc, node.id)}`
            : link
              ? 'Связь'
              : 'Карта'}
        </span>
        <Btn title="Закрыть" onClick={() => st.setSetting('inspector', false)} className="lg:hidden">
          <Icon name="x" size={14} />
        </Btn>
      </div>

      {node && (
        <>
          {sel.length === 1 && (
            <>
              <Section label="Текст">
                <Field
                  key={node.id}
                  value={node.text}
                  rows={2}
                  required
                  onCommit={(v) => st.patch({ text: v.replace(/\s+$/, '') }, [node.id])}
                />
              </Section>
              <Section label="Заметка">
                <Field
                  key={node.id + 'n'}
                  value={node.note ?? ''}
                  rows={4}
                  placeholder="Пусто"
                  onCommit={(v) => st.patch({ note: v.trim() ? v : undefined }, [node.id])}
                />
              </Section>
            </>
          )}

          <Section label="Цвет ветки">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                title="По умолчанию"
                onClick={() => st.setColor(undefined)}
                className={cn(
                  'relative h-5 w-5 border border-ink',
                  !node.color && 'outline-1 outline-offset-2 outline-ink',
                )}
              >
                <span className="absolute top-1/2 left-0 h-px w-[140%] origin-left -rotate-45 bg-ink" />
              </button>
              {PALETTE.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  title={p.label}
                  onClick={() => st.setColor(p.key)}
                  className={cn('h-5 w-5', node.color === p.key && 'outline-1 outline-offset-2 outline-ink')}
                  style={{ background: colorOf(p.key, settings.theme) }}
                />
              ))}
            </div>
          </Section>

          <Section label="Форма">
            <Seg<Shape> value={node.shape ?? 'auto'} options={SHAPES} onChange={(v) => st.setShape(v)} />
          </Section>

          <Section label="Задача">
            <Seg<Task | 'none'>
              value={node.task ?? 'none'}
              options={[
                { value: 'none', label: 'нет' },
                { value: 'todo', label: 'в работе' },
                { value: 'done', label: 'готово' },
              ]}
              onChange={(v) => st.setTask(v === 'none' ? undefined : v)}
            />
          </Section>

          {sel.length === 1 && (
            <Section label="Ветка">
              <div className="mb-2 flex justify-between text-[11px] text-mute">
                <span>потомков</span>
                <span className="text-ink">{descendants(doc, node.id).length - 1}</span>
              </div>
              <div className="flex gap-1">
                <Btn onClick={() => st.addChild()} className="flex-1 border border-line">
                  <Icon name="plus" size={13} /> дочерний
                </Btn>
                <Btn
                  onClick={() => st.startLink()}
                  title="Связать с другим узлом"
                  className="border border-line"
                >
                  <Icon name="link" size={13} />
                </Btn>
                <Btn
                  onClick={() => st.deleteSel()}
                  disabled={node.id === doc.root}
                  title="Удалить ветку"
                  className="border border-line"
                >
                  <Icon name="trash" size={13} />
                </Btn>
              </div>
            </Section>
          )}
        </>
      )}

      {link && (
        <Section label="Связь">
          <p className="mb-3 text-xs leading-relaxed">
            {doc.nodes[link.from]?.text} <span className="text-mute">→</span> {doc.nodes[link.to]?.text}
          </p>
          <Btn onClick={() => st.deleteLink(link.id)} className="w-full border border-line">
            <Icon name="trash" size={13} /> удалить связь
          </Btn>
        </Section>
      )}

      {!node && !link && (
        <>
          <Section label="Раскладка">
            <Seg
              value={doc.layout}
              options={[
                { value: 'right', label: 'вправо' },
                { value: 'both', label: 'обе' },
                { value: 'down', label: 'вниз' },
              ]}
              onChange={(v) => st.setLayoutMode(v)}
            />
          </Section>
          <Section label="Линии">
            <Seg
              value={settings.edge}
              options={[
                { value: 'curve', label: 'кривые' },
                { value: 'elbow', label: 'ломаные' },
                { value: 'straight', label: 'прямые' },
              ]}
              onChange={(v) => st.setSetting('edge', v)}
            />
          </Section>
          <Section label="Сетка">
            <Seg
              value={settings.grid ? 'on' : 'off'}
              options={[
                { value: 'on', label: 'вкл' },
                { value: 'off', label: 'выкл' },
              ]}
              onChange={(v) => st.setSetting('grid', v === 'on')}
            />
          </Section>
          <Section label="Колесо мыши">
            <Seg
              value={settings.wheel}
              options={[
                { value: 'zoom', label: 'масштаб' },
                { value: 'pan', label: 'прокрутка' },
              ]}
              onChange={(v) => st.setSetting('wheel', v)}
            />
          </Section>
          <Section label="Статистика">
            <dl className="space-y-1 text-[11px]">
              {[
                ['узлов', Object.keys(doc.nodes).length],
                ['связей', doc.links.length],
                ['глубина', maxDepth(doc)],
                ['создана', new Date(doc.created).toLocaleDateString('ru-RU')],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between">
                  <dt className="text-mute">{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </Section>
        </>
      )}

      {!link && doc.links.length > 0 && (
        <Section label={`Связи · ${doc.links.length}`}>
          <ul className="space-y-1">
            {doc.links.map((l) => (
              <li key={l.id}>
                <button
                  type="button"
                  onClick={() => st.selectLink(l.id)}
                  className="block w-full truncate text-left text-[11px] hover:bg-hover"
                >
                  {titleOf({ ...doc, root: l.from })} <span className="text-mute">→</span>{' '}
                  {titleOf({ ...doc, root: l.to })}
                </button>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section label="Экспорт">
        <div className="grid grid-cols-3 gap-1">
          {(['png', 'svg', 'json', 'md', 'opml', 'txt'] as const).map((k) => (
            <Btn key={k} onClick={() => void exportAs(k)} className="border border-line uppercase">
              {k}
            </Btn>
          ))}
        </div>
      </Section>

      <div className="mt-auto p-3 text-[10px] text-mute">
        <span style={{ color: th.mute }}>Карты хранятся только в этом браузере.</span>
      </div>
    </aside>
  );
}
