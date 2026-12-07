import { memo } from 'react';
import { type Doc } from '../lib/model';
import { type Box, type EdgeStyle, type Layout, anchorY, edgePath, linkGeom } from '../lib/layout';
import { FONT_NODE, FONT_UI, THEMES, type ThemeName, colorOf } from '../lib/theme';
import { rovingNodeId } from '../lib/a11y';

/** Непрозрачность затемнённых узлов/рёбер в фокус-режиме («показать только эту ветку»). */
export const DIM_OPACITY = 0.16;

interface NodeProps {
  b: Box;
  theme: ThemeName;
  exporting?: boolean;
  /** Полный текст узла — для `aria-label` (не усечённый/перенесённый, как `b.lines`). */
  label?: string;
  selected?: boolean;
  /** `true` — узел вне текущей ветки фокус-режима, затемнить, не убирая из раскладки. */
  dimmed?: boolean;
  /**
   * `true` — это «роувинг»-узел (см. `rovingNodeId`/`shouldSyncTreeFocus` в
   * `lib/a11y.ts`): единственный `treeitem` с `tabIndex=0`, на него реально
   * переносит DOM-фокус `Canvas.tsx` при навигации стрелками/клике — как у
   * нативного `<ul role="tree">`, а не только `aria-selected` без фокуса.
   */
  current?: boolean;
}

/** Один узел. Используется и на холсте, и в экспорте, и как «призрак» при перетаскивании. */
export function NodeShape({ b, theme, exporting, label, selected, dimmed, current }: NodeProps) {
  const th = THEMES[theme];
  const col = colorOf(b.color, theme);
  const fill = b.shape === 'fill';
  const textColor = fill ? th.paper : b.task === 'done' || b.empty ? th.mute : th.ink;
  const cy = b.y + b.h / 2;

  // кружок сворачивания
  let tgx = 0;
  let tgy = 0;
  if (b.kids) {
    if (b.side === 'd') {
      tgx = b.x + b.w / 2;
      tgy = b.y + b.h + 8;
    } else if (b.side === 'l') {
      tgx = b.x - 8;
      tgy = anchorY(b);
    } else {
      tgx = b.x + b.w + 8;
      tgy = anchorY(b);
    }
  }

  return (
    <g
      className="nd"
      data-node={exporting ? undefined : b.id}
      role={exporting ? undefined : 'treeitem'}
      aria-level={exporting ? undefined : b.depth + 1}
      aria-selected={exporting ? undefined : selected}
      aria-expanded={exporting || !b.kids ? undefined : !b.collapsed}
      aria-label={exporting ? undefined : label}
      tabIndex={exporting ? undefined : current ? 0 : -1}
      opacity={dimmed ? DIM_OPACITY : undefined}
    >
      {!exporting && <rect x={b.x} y={b.y} width={b.w} height={b.h} fill="transparent" />}
      {b.shape === 'fill' && <rect x={b.x} y={b.y} width={b.w} height={b.h} fill={col ?? th.ink} />}
      {b.shape === 'box' && (
        <rect
          x={b.x + 0.5}
          y={b.y + 0.5}
          width={b.w - 1}
          height={b.h - 1}
          fill={th.paper}
          stroke={col ?? th.ink}
          strokeWidth={1.25}
        />
      )}
      {b.shape === 'line' && (
        <line
          x1={b.x}
          x2={b.x + b.w}
          y1={b.y + b.h}
          y2={b.y + b.h}
          stroke={col ?? th.edge}
          strokeWidth={1.5}
        />
      )}

      {b.task && (
        <g data-check={exporting ? undefined : b.id} style={{ cursor: 'pointer' }}>
          <rect x={b.x + b.px - 4} y={cy - 10} width={20} height={20} fill="transparent" />
          <rect
            x={b.x + b.px + 0.5}
            y={cy - 5.5}
            width={11}
            height={11}
            fill="none"
            stroke={textColor}
            strokeWidth={1.25}
          />
          {b.task === 'done' && (
            <path
              d={`M${b.x + b.px + 3} ${cy}l2.6 2.8 4-5.2`}
              fill="none"
              stroke={textColor}
              strokeWidth={1.5}
            />
          )}
        </g>
      )}

      <text
        fontFamily={FONT_NODE}
        fontSize={b.fs}
        fontWeight={b.fw}
        fill={textColor}
        dominantBaseline="central"
        textDecoration={b.task === 'done' ? 'line-through' : undefined}
        opacity={b.empty ? 0.7 : 1}
        style={{ pointerEvents: 'none' }}
      >
        {b.lines.map((l, i) => (
          <tspan key={i} x={b.x + b.tx} y={b.y + b.py + b.lh * (i + 0.5)}>
            {l || ' '}
          </tspan>
        ))}
      </text>

      {b.note && (
        <g stroke={textColor} strokeWidth={1.25} opacity={0.75}>
          <path
            d={`M${b.x + b.w - b.px - 10} ${cy - 4}h10M${b.x + b.w - b.px - 10} ${cy}h10M${b.x + b.w - b.px - 10} ${cy + 4}h6`}
          />
        </g>
      )}

      {b.kids && (!exporting || b.collapsed) && (
        <g
          data-toggle={exporting ? undefined : b.id}
          className={b.collapsed ? 'tg on' : 'tg'}
          style={{ cursor: 'pointer' }}
        >
          <circle cx={tgx} cy={tgy} r={7.5} fill={th.paper} stroke={col ?? th.edge} strokeWidth={1.25} />
          <text
            x={tgx}
            y={tgy}
            textAnchor="middle"
            dominantBaseline="central"
            fontFamily={FONT_UI}
            fontSize={b.collapsed && b.hidden > 99 ? 7 : 9}
            fill={th.ink}
            style={{ pointerEvents: 'none' }}
          >
            {b.collapsed ? b.hidden : '−'}
          </text>
        </g>
      )}
    </g>
  );
}

interface Props {
  doc: Doc;
  layout: Layout;
  theme: ThemeName;
  edge: EdgeStyle;
  exporting?: boolean;
  /** Текущее выделение — для `aria-selected` на узлах (см. NodeShape). */
  sel?: string[];
  /**
   * «Якорь» клавиатурной навигации (`store.focus`) — узел, на который
   * реально переносится DOM-фокус (см. `NodeShape.current`/`rovingNodeId`).
   * `undefined`/`null` (ничего не выделено) откатывается на корень карты.
   */
  focusId?: string | null;
  /**
   * Набор id, оставшихся в фокусе («показать только эту ветку»): узел,
   * его предки и потомки. Всё, чего нет в наборе, рисуется затемнённым —
   * `undefined`/`null` означает, что фокус-режим выключен (ничего не дим).
   */
  branchFocus?: Set<string> | null;
}

export const MapGraphic = memo(function MapGraphic({
  doc,
  layout,
  theme,
  edge,
  exporting,
  sel,
  focusId,
  branchFocus,
}: Props) {
  const th = THEMES[theme];
  const { boxes, order } = layout;
  const rovingId = rovingNodeId(focusId ?? null, doc.root);
  const dim = (id: string) => !!branchFocus && !branchFocus.has(id);
  return (
    <g role={exporting ? undefined : 'tree'} aria-label={exporting ? undefined : 'Карта разума'}>
      {order.slice(1).map((id) => {
        const c = boxes[id];
        const p = boxes[doc.nodes[id].parent!];
        if (!p) return null;
        const col = colorOf(c.color, theme);
        return (
          <path
            key={id}
            d={edgePath(p, c, edge)}
            fill="none"
            stroke={col ?? th.edge}
            strokeWidth={c.depth === 1 ? 2 : c.depth === 2 ? 1.5 : 1.25}
            opacity={dim(id) ? DIM_OPACITY : undefined}
          />
        );
      })}

      {doc.links.map((l) => {
        const a = boxes[l.from];
        const b = boxes[l.to];
        if (!a || !b) return null;
        const g = linkGeom(a, b);
        return (
          <g
            key={l.id}
            data-link={exporting ? undefined : l.id}
            style={{ cursor: 'pointer' }}
            opacity={dim(l.from) || dim(l.to) ? DIM_OPACITY : undefined}
          >
            {!exporting && <path d={g.d} fill="none" stroke="transparent" strokeWidth={14} />}
            <path d={g.d} fill="none" stroke={th.mute} strokeWidth={1.25} strokeDasharray="5 4" />
            <polygon points={g.arrow} fill={th.mute} />
          </g>
        );
      })}

      {order.map((id) => (
        <NodeShape
          key={id}
          b={boxes[id]}
          theme={theme}
          exporting={exporting}
          label={exporting ? undefined : doc.nodes[id]?.text.replace(/\s+/g, ' ').trim() || 'Пустой узел'}
          selected={!exporting && sel?.includes(id)}
          dimmed={dim(id)}
          current={!exporting && id === rovingId}
        />
      ))}
    </g>
  );
});
