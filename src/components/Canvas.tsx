import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cancelFly, useStore } from '../store';
import { type Doc, descendants, focusBranch, topLevel } from '../lib/model';
import { type Drop, type Layout, type Pt, dropTarget, linkGeom } from '../lib/layout';
import { HOME, MOD, type View, fitView, zoomAt } from '../lib/view';
import { FONT_NODE, THEMES } from '../lib/theme';
import { detectSwipe } from '../lib/gestures';
import { rovingNodeId, shouldSyncTreeFocus } from '../lib/a11y';
import { MapGraphic, NodeShape } from './MapGraphic';

interface Props {
  doc: Doc;
  layout: Layout;
}

type Drag =
  | { kind: 'pan'; sx: number; sy: number; ox: number; oy: number; moved: boolean }
  | {
      kind: 'node';
      id: string;
      sx: number;
      sy: number;
      t0: number;
      pointerType: string;
      moved: boolean;
      ids: string[];
      exclude: Set<string>;
      additive: boolean;
      wasSel: boolean;
    }
  | { kind: 'marquee'; sx: number; sy: number; base: string[] };

interface DragVis {
  ids: string[];
  dx: number;
  dy: number;
  drop: Drop | null;
}

const getView = (): View => {
  const s = useStore.getState();
  return s.views[s.activeId] ?? HOME;
};

export function Canvas({ doc, layout }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const drag = useRef<Drag | null>(null);
  const lastClick = useRef({ id: '', t: 0 });
  const latest = useRef({ doc, layout });
  latest.current = { doc, layout };

  const activeId = useStore((s) => s.activeId);
  const view = useStore((s) => s.views[s.activeId]) ?? HOME;
  const hasView = useStore((s) => !!s.views[s.activeId]);
  const vp = useStore((s) => s.viewport);
  const sel = useStore((s) => s.sel);
  const focus = useStore((s) => s.focus);
  const selLink = useStore((s) => s.selLink);
  const editing = useStore((s) => s.editing);
  const linkFrom = useStore((s) => s.linkFrom);
  const settings = useStore((s) => s.settings);
  const branchFocus = useStore((s) => s.branchFocus);
  const palette = useStore((s) => s.palette);
  const help = useStore((s) => s.help);
  const confirm = useStore((s) => s.confirm);
  const contextMenu = useStore((s) => s.contextMenu);
  const th = THEMES[settings.theme];
  const branchSet = branchFocus && doc.nodes[branchFocus] ? focusBranch(doc, branchFocus) : null;

  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; cx: number; cy: number } | null>(null);
  const longPress = useRef<{ timer: number; el: Element; x: number; y: number } | null>(null);
  const clearLongPress = () => {
    if (longPress.current) {
      window.clearTimeout(longPress.current.timer);
      longPress.current = null;
    }
  };

  const [dv, setDv] = useState<DragVis | null>(null);
  const [mq, setMq] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [ptr, setPtr] = useState<Pt | null>(null);
  const [panning, setPanning] = useState(false);

  /* ---------- размер области ---------- */
  useLayoutEffect(() => {
    const el = wrap.current!;
    const report = () => useStore.getState().setViewport(el.clientWidth, el.clientHeight);
    const ro = new ResizeObserver(report);
    ro.observe(el);
    report();
    return () => ro.disconnect();
  }, []);

  /* ---------- первичное вписывание ---------- */
  useLayoutEffect(() => {
    if (!hasView && vp.w > 0) useStore.getState().setView(fitView(latest.current.layout.bounds, vp, 1));
  }, [hasView, vp.w > 0, activeId]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- колесо ---------- */
  useEffect(() => {
    const el = wrap.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      cancelFly();
      const st = useStore.getState();
      const v = getView();
      const r = el.getBoundingClientRect();
      const zoom = e.ctrlKey || e.metaKey || st.settings.wheel === 'zoom';
      if (zoom) {
        const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
        const f = Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0016));
        st.setView(zoomAt(v, e.clientX - r.left, e.clientY - r.top, f));
      } else {
        st.setView({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY });
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  /* ---------- держим выбранный узел в кадре ---------- */
  const fb = focus ? layout.boxes[focus] : undefined;
  useEffect(() => {
    if (!fb || vp.w === 0 || drag.current || !useStore.getState().views[useStore.getState().activeId]) return;
    const v = getView();
    const m = 48;
    const l = fb.x * v.k + v.x;
    const t = fb.y * v.k + v.y;
    const r = l + fb.w * v.k;
    const b = t + fb.h * v.k;
    let dx = 0;
    let dy = 0;
    if (l < m) dx = m - l;
    else if (r > vp.w - m) dx = vp.w - m - r;
    if (t < m) dy = m - t;
    else if (b > vp.h - m) dy = vp.h - m - b;
    if (dx || dy) useStore.getState().flyTo({ ...v, x: v.x + dx, y: v.y + dy });
  }, [focus, fb?.x, fb?.y]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- фокус на редакторе ---------- */
  useLayoutEffect(() => {
    const ta = taRef.current;
    if (!ta || !editing) return;
    ta.focus({ preventScroll: true });
    if (editing.caret === 'all') ta.select();
    else ta.setSelectionRange(ta.value.length, ta.value.length);
  }, [editing?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * ---------- реальный DOM-фокус на «текущем» узле дерева (roving tabindex) ----------
   * Как у нативного `<ul role="tree">`: ровно один `treeitem` имеет
   * `tabIndex=0` (см. `MapGraphic`/`rovingNodeId`), и при навигации стрелками
   * или клике по узлу (оба меняют `store.focus`), либо при выходе из
   * редактора/диалога (`shouldSyncTreeFocus` становится снова `true`) мы
   * переносим туда реальный фокус браузера — иначе скринридер не объявляет
   * переход между узлами, он лишь видит `aria-selected`, не связанный с
   * фокусом (см. ROADMAP). Не трогаем фокус на первом рендере (иначе
   * загрузка страницы сама уводила бы фокус с начала документа в карту без
   * действия пользователя).
   *
   * `syncKey` сравнивается с предыдущим значением вместо флага «первый ли
   * это вызов» — эффект с такими же зависимостями на монтировании в dev-React
   * (`<StrictMode>`) вызывается дважды (mount → cleanup → mount), и флаг,
   * выставленный первым вызовом, не сбросился бы ко второму; сравнение же
   * значений идемпотентно при повторном вызове с теми же входами.
   */
  const gateOpen = shouldSyncTreeFocus({ editing, palette, help, confirm, contextMenu });
  const syncKey = `${focus ?? ''}|${gateOpen}`;
  const prevSyncKey = useRef(syncKey);
  useEffect(() => {
    if (syncKey === prevSyncKey.current) return;
    prevSyncKey.current = syncKey;
    if (!focus || !gateOpen) return;
    const id = rovingNodeId(focus, doc.root);
    const el = wrap.current?.querySelector<SVGGElement>(`[data-node="${CSS.escape(id)}"]`);
    if (el && document.activeElement !== el) el.focus({ preventScroll: true });
  }, [syncKey, focus, gateOpen, doc.root]);

  useEffect(() => {
    if (!linkFrom) setPtr(null);
  }, [linkFrom]);

  useEffect(() => clearLongPress, []);

  /* ---------- указатель ---------- */
  const toLocal = (e: { clientX: number; clientY: number }) => {
    const r = wrap.current!.getBoundingClientRect();
    const v = getView();
    const sx = e.clientX - r.left;
    const sy = e.clientY - r.top;
    return { sx, sy, x: (sx - v.x) / v.k, y: (sy - v.y) / v.k };
  };

  /**
   * Открывает контекстное меню: по узлу/связи под `el` либо по пустому холсту.
   * Выбор узла/связи, на которые открыли меню, синхронизирует само построение
   * пунктов меню (см. lib/contextMenu.ts) — здесь только определяем цель.
   */
  const openContextMenuAt = (el: Element, x: number, y: number) => {
    const st = useStore.getState();
    const nd = el.closest('[data-node]');
    const lk = el.closest('[data-link]');
    if (nd) {
      st.openContextMenu(x, y, { kind: 'node', id: nd.getAttribute('data-node')! });
    } else if (lk) {
      st.openContextMenu(x, y, { kind: 'link', id: lk.getAttribute('data-link')! });
    } else {
      st.select([]);
      st.openContextMenu(x, y, { kind: 'canvas' });
    }
  };

  const onContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).tagName === 'TEXTAREA') return;
    e.preventDefault();
    clearLongPress();
    openContextMenuAt(e.target as Element, e.clientX, e.clientY);
  };

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button > 1) return;
    if ((e.target as HTMLElement).tagName === 'TEXTAREA') return;
    if (useStore.getState().contextMenu) useStore.getState().closeContextMenu();
    const st = useStore.getState();
    if (e.pointerType !== 'mouse') {
      const lp = toLocal(e);
      pointers.current.set(e.pointerId, { x: lp.sx, y: lp.sy });
      if (pointers.current.size === 2) {
        // два пальца — масштабирование щипком
        clearLongPress();
        drag.current = null;
        setDv(null);
        setMq(null);
        setPanning(false);
        const [a, b] = [...pointers.current.values()];
        pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
        wrap.current!.setPointerCapture(e.pointerId);
        cancelFly();
        return;
      }
      if (pointers.current.size > 2) return;
      if (pointers.current.size === 1) {
        // долгое нажатие одним пальцем — контекстное меню (аналог правого клика)
        const startEl = e.target as Element;
        const cx = e.clientX;
        const cy = e.clientY;
        const pid = e.pointerId;
        longPress.current = {
          el: startEl,
          x: cx,
          y: cy,
          timer: window.setTimeout(() => {
            longPress.current = null;
            drag.current = null;
            setDv(null);
            setMq(null);
            setPanning(false);
            try {
              wrap.current?.releasePointerCapture(pid);
            } catch {
              /* ignore */
            }
            openContextMenuAt(startEl, cx, cy);
          }, 550),
        };
      }
    }
    // снимаем фокус с полей (инспектор и т. п.); открытый редактор узла применится через onBlur
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (useStore.getState().editing) useStore.getState().commitEdit();
    cancelFly();
    const el = e.target as Element;
    const p = toLocal(e);
    const v = getView();
    const start = (d: Drag) => {
      drag.current = d;
      wrap.current!.setPointerCapture(e.pointerId);
    };
    const startPan = () => {
      start({ kind: 'pan', sx: p.sx, sy: p.sy, ox: v.x, oy: v.y, moved: false });
      setPanning(true);
    };

    if (e.button === 1) {
      e.preventDefault();
      startPan();
      return;
    }

    const tg = el.closest('[data-toggle]');
    if (tg) {
      st.toggleCollapse(tg.getAttribute('data-toggle')!);
      return;
    }
    const ck = el.closest('[data-check]');
    if (ck) {
      st.toggleDone(ck.getAttribute('data-check')!);
      return;
    }
    const nd = el.closest('[data-node]');
    if (nd) {
      const id = nd.getAttribute('data-node')!;
      if (st.linkFrom) {
        st.finishLink(id);
        return;
      }
      const now = Date.now();
      if (lastClick.current.id === id && now - lastClick.current.t < 380) {
        lastClick.current = { id: '', t: 0 };
        st.startEdit(id);
        return;
      }
      lastClick.current = { id, t: now };
      const additive = e.shiftKey || e.ctrlKey || e.metaKey;
      const wasSel = st.sel.includes(id);
      if (additive) st.toggleSelect(id);
      else if (!wasSel) st.select([id]);
      const { doc } = latest.current;
      const cur = useStore.getState().sel;
      if (!cur.includes(id) || id === doc.root) return;
      const ids = topLevel(doc, cur).filter((i) => i !== doc.root);
      if (!ids.length) return;
      const exclude = new Set(ids.flatMap((i) => descendants(doc, i)));
      start({
        kind: 'node',
        id,
        sx: p.sx,
        sy: p.sy,
        t0: Date.now(),
        pointerType: e.pointerType,
        moved: false,
        ids,
        exclude,
        additive,
        wasSel,
      });
      return;
    }
    const lk = el.closest('[data-link]');
    if (lk) {
      st.selectLink(lk.getAttribute('data-link')!);
      return;
    }

    if (st.linkFrom) st.cancelLink();
    if (e.shiftKey) {
      start({ kind: 'marquee', sx: p.sx, sy: p.sy, base: st.sel });
      return;
    }
    startPan();
  };

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = useStore.getState();
    if (
      longPress.current &&
      Math.hypot(e.clientX - longPress.current.x, e.clientY - longPress.current.y) > 10
    ) {
      clearLongPress();
    }
    if (pointers.current.has(e.pointerId)) {
      const lp = toLocal(e);
      pointers.current.set(e.pointerId, { x: lp.sx, y: lp.sy });
      if (pinch.current && pointers.current.size >= 2) {
        const [a, b] = [...pointers.current.values()];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        const cx = (a.x + b.x) / 2;
        const cy = (a.y + b.y) / 2;
        const pc = pinch.current;
        const zoomed = zoomAt(getView(), cx, cy, dist / Math.max(1, pc.d));
        st.setView({ ...zoomed, x: zoomed.x + (cx - pc.cx), y: zoomed.y + (cy - pc.cy) });
        pinch.current = { d: dist, cx, cy };
        return;
      }
    }
    if (st.linkFrom) setPtr(toLocal(e));
    const d = drag.current;
    if (!d) return;
    const p = toLocal(e);
    const v = getView();
    if (d.kind === 'pan') {
      if (!d.moved && Math.hypot(p.sx - d.sx, p.sy - d.sy) < 3) return;
      d.moved = true;
      st.setView({ k: v.k, x: d.ox + p.sx - d.sx, y: d.oy + p.sy - d.sy });
    } else if (d.kind === 'node') {
      if (!d.moved && Math.hypot(p.sx - d.sx, p.sy - d.sy) < 5) return;
      d.moved = true;
      const { doc: dd, layout: ll } = latest.current;
      setDv({
        ids: d.ids,
        dx: (p.sx - d.sx) / v.k,
        dy: (p.sy - d.sy) / v.k,
        drop: dropTarget(ll, dd, p.x, p.y, d.exclude),
      });
    } else {
      setMq({ x1: d.sx, y1: d.sy, x2: p.sx, y2: p.sy });
      const x0 = (Math.min(d.sx, p.sx) - v.x) / v.k;
      const x1 = (Math.max(d.sx, p.sx) - v.x) / v.k;
      const y0 = (Math.min(d.sy, p.sy) - v.y) / v.k;
      const y1 = (Math.max(d.sy, p.sy) - v.y) / v.k;
      const { layout: ll } = latest.current;
      const hits = ll.order.filter((id) => {
        const b = ll.boxes[id];
        return b.x < x1 && b.x + b.w > x0 && b.y < y1 && b.y + b.h > y0;
      });
      const ids = Array.from(new Set([...d.base, ...hits]));
      const curSel = st.sel;
      if (ids.length !== curSel.length || ids.some((id, i) => id !== curSel[i])) st.select(ids);
    }
  };

  const finish = (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    clearLongPress();
    const wasPinch = pinch.current !== null;
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (wasPinch) {
      drag.current = null;
      return;
    }
    const d = drag.current;
    drag.current = null;
    setPanning(false);
    try {
      wrap.current!.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    setDv(null);
    setMq(null);
    if (!d || cancelled) return;
    const st = useStore.getState();
    if (d.kind === 'pan') {
      if (!d.moved) {
        st.select([]);
        if (st.branchFocus) st.exitBranchFocus();
      }
    } else if (d.kind === 'node') {
      if (d.moved) {
        const p = toLocal(e);
        const { doc: dd, layout: ll } = latest.current;
        const drop = dropTarget(ll, dd, p.x, p.y, d.exclude);
        if (drop) st.dropNodes(d.ids, drop);
        else if (d.pointerType !== 'mouse') {
          // Перетаскивание пальцем, не попавшее на точку сброса — проверяем,
          // не был ли это свайп (быстрый «флик»), а не неточная попытка
          // перенести ветку. См. lib/gestures.ts про выбор порогов.
          const dir = detectSwipe({ dx: p.sx - d.sx, dy: p.sy - d.sy, durationMs: Date.now() - d.t0 });
          if (dir === 'left') {
            st.deleteSel();
            st.notify(`Удалено свайпом · ${MOD}+Z — отменить`);
          } else if (dir === 'right') {
            st.toggleCollapse();
          }
        }
      } else if (!d.additive && d.wasSel && st.sel.length > 1) st.select([d.id]);
    }
  };

  /* ---------- редактор ---------- */
  const onEditKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    e.stopPropagation();
    if (e.nativeEvent.isComposing) return;
    const st = useStore.getState();
    if (e.key === 'Escape') {
      e.preventDefault();
      st.cancelEdit();
    } else if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      st.commitEdit(st.editing?.isNew && !e.ctrlKey && !e.metaKey ? 'sibling' : undefined);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      st.commitEdit(e.shiftKey ? undefined : 'child');
    }
  };

  const eb = editing ? layout.boxes[editing.id] : undefined;
  const gridSize = 24 * view.k;
  const showGrid = settings.grid && gridSize > 7;

  const renderDrop = () => {
    if (!dv?.drop) return null;
    const b = layout.boxes[dv.drop.id];
    if (!b) return null;
    const z = dv.drop.zone;
    if (z === 'child')
      return (
        <rect
          x={b.x - 5}
          y={b.y - 5}
          width={b.w + 10}
          height={b.h + 10}
          fill={th.ink}
          fillOpacity={0.08}
          stroke={th.ink}
          strokeWidth={2}
        />
      );
    if (doc.layout !== 'down') {
      const y = z === 'before' ? b.y - 6 : b.y + b.h + 6;
      return <line x1={b.x - 4} x2={b.x + b.w + 4} y1={y} y2={y} stroke={th.ink} strokeWidth={3} />;
    }
    const x = z === 'before' ? b.x - 8 : b.x + b.w + 8;
    return <line x1={x} x2={x} y1={b.y - 4} y2={b.y + b.h + 4} stroke={th.ink} strokeWidth={3} />;
  };

  const selLinkDef = selLink ? doc.links.find((l) => l.id === selLink) : undefined;
  const linkSrc = linkFrom ? layout.boxes[linkFrom] : undefined;

  return (
    <div
      ref={wrap}
      tabIndex={-1}
      role="application"
      aria-roledescription="карта разума"
      aria-label="Холст карты разума"
      className={`absolute inset-0 touch-none overflow-hidden outline-none select-none ${
        panning ? 'cursor-grabbing' : linkFrom ? 'cursor-crosshair' : 'cursor-default'
      }`}
      style={{
        backgroundImage: showGrid ? `radial-gradient(${th.faint} 1px, transparent 1.2px)` : undefined,
        backgroundSize: showGrid ? `${gridSize}px ${gridSize}px` : undefined,
        backgroundPosition: showGrid ? `${view.x}px ${view.y}px` : undefined,
      }}
      onMouseDown={(e) => {
        // не даём контейнеру забирать фокус у редактора узла
        if ((e.target as HTMLElement).tagName !== 'TEXTAREA') e.preventDefault();
      }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={(e) => finish(e, false)}
      onPointerCancel={(e) => finish(e, true)}
      onContextMenu={onContextMenu}
    >
      <svg className="absolute inset-0 h-full w-full">
        <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
          <MapGraphic
            doc={doc}
            layout={layout}
            theme={settings.theme}
            edge={settings.edge}
            sel={sel}
            focusId={focus}
            branchFocus={branchSet}
          />

          {dv &&
            dv.ids.map((id) => {
              const b = layout.boxes[id];
              return b ? (
                <rect key={id} x={b.x} y={b.y} width={b.w} height={b.h} fill={th.paper} opacity={0.6} />
              ) : null;
            })}

          {selLinkDef && layout.boxes[selLinkDef.from] && layout.boxes[selLinkDef.to] && (
            <path
              d={linkGeom(layout.boxes[selLinkDef.from], layout.boxes[selLinkDef.to]).d}
              fill="none"
              stroke={th.ink}
              strokeWidth={2}
              strokeDasharray="5 4"
              pointerEvents="none"
            />
          )}

          {sel.map((id) => {
            const b = layout.boxes[id];
            if (!b || id === editing?.id) return null;
            const primary = id === focus;
            return (
              <rect
                key={id}
                x={b.x - 4}
                y={b.y - 4}
                width={b.w + 8}
                height={b.h + 8}
                fill="none"
                stroke={th.ink}
                strokeWidth={primary ? 1.5 : 1}
                strokeDasharray={primary ? undefined : '3 3'}
                pointerEvents="none"
              />
            );
          })}

          {linkSrc && (
            <>
              <rect
                x={linkSrc.x - 4}
                y={linkSrc.y - 4}
                width={linkSrc.w + 8}
                height={linkSrc.h + 8}
                fill="none"
                stroke={th.ink}
                strokeWidth={2}
                strokeDasharray="4 3"
                pointerEvents="none"
              />
              {ptr && (
                <line
                  x1={linkSrc.x + linkSrc.w / 2}
                  y1={linkSrc.y + linkSrc.h / 2}
                  x2={ptr.x}
                  y2={ptr.y}
                  stroke={th.ink}
                  strokeWidth={1.25}
                  strokeDasharray="4 3"
                  pointerEvents="none"
                />
              )}
            </>
          )}

          {renderDrop()}

          {dv &&
            dv.ids.map((id) => {
              const b = layout.boxes[id];
              return b ? (
                <g key={id} transform={`translate(${dv.dx} ${dv.dy})`} opacity={0.75} pointerEvents="none">
                  <NodeShape b={b} theme={settings.theme} exporting />
                </g>
              ) : null;
            })}
        </g>
      </svg>

      {mq && (
        <div
          className="pointer-events-none absolute border border-ink bg-ink/5"
          style={{
            left: Math.min(mq.x1, mq.x2),
            top: Math.min(mq.y1, mq.y2),
            width: Math.abs(mq.x2 - mq.x1),
            height: Math.abs(mq.y2 - mq.y1),
          }}
        />
      )}

      {editing && eb && (
        <textarea
          key={editing.id}
          ref={taRef}
          value={editing.draft}
          spellCheck={false}
          rows={1}
          wrap="soft"
          onChange={(e) => useStore.getState().setDraft(e.target.value)}
          onKeyDown={onEditKey}
          onBlur={() => {
            const s = useStore.getState();
            if (s.editing?.id === editing.id) s.commitEdit();
          }}
          className="absolute top-0 left-0 m-0 resize-none overflow-hidden border-0 bg-paper text-ink outline-[1.5px] outline-ink"
          style={{
            width: eb.w,
            height: eb.h,
            transform: `translate(${eb.x * view.k + view.x}px, ${eb.y * view.k + view.y}px) scale(${view.k})`,
            transformOrigin: '0 0',
            padding: `${eb.py}px ${eb.px + (eb.note ? 18 : 0)}px ${eb.py}px ${eb.tx}px`,
            fontSize: eb.fs,
            fontWeight: eb.fw,
            lineHeight: `${eb.lh}px`,
            fontFamily: FONT_NODE,
            whiteSpace: 'pre-wrap',
            overflowWrap: 'break-word',
          }}
        />
      )}
    </div>
  );
}
