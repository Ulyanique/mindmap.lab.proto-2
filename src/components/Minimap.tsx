import { cancelFly, useStore } from '../store';
import { type Layout } from '../lib/layout';
import { THEMES } from '../lib/theme';
import { HOME } from '../lib/view';

const W = 184;
const H = 116;

export function Minimap({ layout }: { layout: Layout }) {
  const view = useStore((s) => s.views[s.activeId]) ?? HOME;
  const vp = useStore((s) => s.viewport);
  const theme = useStore((s) => s.settings.theme);
  const th = THEMES[theme];

  const pad = 80;
  const b = layout.bounds;
  const bx = b.x - pad;
  const by = b.y - pad;
  const bw = b.w + pad * 2;
  const bh = b.h + pad * 2;
  const sc = Math.min(W / bw, H / bh);
  const ox = (W - bw * sc) / 2;
  const oy = (H - bh * sc) / 2;

  const vx = -view.x / view.k;
  const vy = -view.y / view.k;
  const vw = vp.w / view.k;
  const vh = vp.h / view.k;

  const moveTo = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const wx = (e.clientX - r.left - ox) / sc + bx;
    const wy = (e.clientY - r.top - oy) / sc + by;
    useStore.getState().setView({ k: view.k, x: vp.w / 2 - wx * view.k, y: vp.h / 2 - wy * view.k });
  };

  return (
    <div className="absolute right-3 bottom-3 border border-ink bg-paper">
      <svg
        width={W}
        height={H}
        className="block cursor-pointer touch-none"
        onPointerDown={(e) => {
          cancelFly();
          e.currentTarget.setPointerCapture(e.pointerId);
          moveTo(e);
        }}
        onPointerMove={(e) => {
          if (e.buttons & 1) moveTo(e);
        }}
      >
        {layout.order.map((id) => {
          const x = layout.boxes[id];
          return (
            <rect
              key={id}
              x={ox + (x.x - bx) * sc}
              y={oy + (x.y - by) * sc}
              width={Math.max(1.5, x.w * sc)}
              height={Math.max(1.5, x.h * sc)}
              fill={x.depth === 0 ? th.ink : th.mute}
              opacity={x.depth === 0 ? 1 : 0.65}
            />
          );
        })}
        <rect
          x={ox + (vx - bx) * sc}
          y={oy + (vy - by) * sc}
          width={vw * sc}
          height={vh * sc}
          fill={th.ink}
          fillOpacity={0.06}
          stroke={th.ink}
          strokeWidth={1}
        />
      </svg>
    </div>
  );
}
