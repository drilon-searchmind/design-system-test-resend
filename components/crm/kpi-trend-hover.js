"use client";

import { createPortal } from "react-dom";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";

import { placeHoverFloat, releaseHoverFloat, updateHoverFloatSize } from "@/lib/crm/hover-float-place";
import { cn } from "@/lib/utils";

/**
 * @typedef {{ label: string; value: number | null }} KpiTrendPoint
 */

const CHART_W = 264;
const CHART_H = 96;
const PAD_Y = 6;
const PANEL_W = CHART_W + 26;
const EST_H = 198;

/** @param {number} v */
function defaultFormat(v) {
  return new Intl.NumberFormat("da-DK", { maximumFractionDigits: 1 }).format(v);
}

/**
 * Bar chart of up to 12 monthly points (last bar = current month, highlighted).
 * @param {{ points: KpiTrendPoint[]; format: (v: number) => string }} props
 */
function KpiTrendChart({ points, format }) {
  const values = points.map((p) => (typeof p.value === "number" && Number.isFinite(p.value) ? p.value : null));
  const nums = values.filter((v) => v != null);
  const max = nums.length ? Math.max(...nums, 0) : 0;
  const min = nums.length ? Math.min(...nums, 0) : 0;
  const span = max - min || 1;
  const slot = CHART_W / Math.max(points.length, 1);
  const barW = Math.max(4, slot - 6);
  const zeroY = PAD_Y + ((max - 0) / span) * (CHART_H - PAD_Y * 2);

  const first = nums[0];
  const last = values[values.length - 1];

  return (
    <div>
      <svg width={CHART_W} height={CHART_H} viewBox={`0 0 ${CHART_W} ${CHART_H}`} role="img" aria-hidden>
        <line x1={0} x2={CHART_W} y1={zeroY} y2={zeroY} className="stroke-border" strokeWidth={1} />
        {values.map((v, i) => {
          if (v == null) return null;
          const y = PAD_Y + ((max - v) / span) * (CHART_H - PAD_Y * 2);
          const top = Math.min(y, zeroY);
          const h = Math.max(1.5, Math.abs(zeroY - y));
          const isLast = i === values.length - 1;
          return (
            <rect
              key={points[i].label}
              x={i * slot + (slot - barW) / 2}
              y={top}
              width={barW}
              height={h}
              rx={2}
              className={isLast ? "fill-agency-brand" : "fill-agency-brand-border"}
            />
          );
        })}
      </svg>
      <div className="mt-1 flex justify-between text-[10px] text-fg-quiet">
        <span>{points[0]?.label}</span>
        <span>{points[points.length - 1]?.label}</span>
      </div>
      <div className="mt-2 flex justify-between gap-3 border-t border-border pt-2 text-[11px] tabular-nums text-fg-muted">
        <span>Højeste: {nums.length ? format(Math.max(...nums)) : "–"}</span>
        <span>
          Nu: <span className="font-semibold text-fg">{last != null ? format(last) : "–"}</span>
          {first != null && last != null && first !== 0 ?
            <span className="ml-1 text-fg-quiet">
              ({last >= first ? "+" : ""}
              {Math.round(((last - first) / Math.abs(first)) * 100)}% over perioden)
            </span>
          : null}
        </span>
      </div>
    </div>
  );
}

/**
 * Wraps a KPI box: hovering (or focusing) shows a 12-month trend chart.
 * Renders children unchanged when there are fewer than 2 points with data.
 * @param {{
 *   children: import('react').ReactNode;
 *   title: string;
 *   points: KpiTrendPoint[] | null | undefined;
 *   format?: (v: number) => string;
 *   className?: string;
 * }} props
 */
export function KpiTrendHover({ children, title, points, format = defaultFormat, className }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const ref = useRef(/** @type {HTMLDivElement | null} */ (null));
  const panelRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const id = useId();
  const floatId = `kpi-trend:${id}`;

  const place = useCallback(
    (height = EST_H) => {
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const next = placeHoverFloat({
        id: floatId,
        anchorRect: rect,
        width: PANEL_W,
        height,
        prefer: "below",
      });
      setPos(next);
    },
    [floatId],
  );

  const show = useCallback(() => {
    place(EST_H);
    setOpen(true);
  }, [place]);

  const hide = useCallback(() => {
    setOpen(false);
    releaseHoverFloat(floatId);
  }, [floatId]);

  useLayoutEffect(() => {
    if (!open || !panelRef.current || !ref.current) return;
    const box = panelRef.current.getBoundingClientRect();
    const height = Math.max(1, Math.ceil(box.height));
    const width = Math.max(1, Math.ceil(box.width));
    updateHoverFloatSize(floatId, { width, height });
    const next = placeHoverFloat({
      id: floatId,
      anchorRect: ref.current.getBoundingClientRect(),
      width,
      height,
      prefer: "below",
    });
    setPos((prev) => (prev.top === next.top && prev.left === next.left ? prev : next));
  }, [open, points, title, floatId]);

  useEffect(() => () => releaseHoverFloat(floatId), [floatId]);

  const usable = (points ?? []).filter((p) => typeof p.value === "number" && Number.isFinite(p.value));
  if (!points || usable.length < 2) {
    return <div className={cn("min-w-0", className)}>{children}</div>;
  }

  return (
    <div
      ref={ref}
      className={cn("relative min-w-0", className)}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
      aria-describedby={open ? id : undefined}
    >
      {children}
      {open && typeof document !== "undefined" ?
        createPortal(
          <div
            ref={panelRef}
            id={id}
            role="tooltip"
            className="pointer-events-none fixed z-[200] rounded-xl border border-border bg-canvas p-3 text-fg shadow-xl"
            style={{ top: pos.top, left: pos.left, width: PANEL_W }}
          >
            <p className="mb-2 text-[11px] font-semibold tracking-[-0.01em] text-fg">{title} · seneste 12 mdr.</p>
            <KpiTrendChart points={points} format={format} />
          </div>,
          document.body,
        )
      : null}
    </div>
  );
}
