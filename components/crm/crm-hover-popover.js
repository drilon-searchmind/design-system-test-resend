"use client";

import { createPortal } from "react-dom";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";

import { placeHoverFloat, releaseHoverFloat, updateHoverFloatSize } from "@/lib/crm/hover-float-place";
import { cn } from "@/lib/utils";

const DEFAULT_EST_H = 160;
const DEFAULT_W = 300;

/**
 * @param {{
 *   children: import('react').ReactNode;
 *   title?: string;
 *   content: import('react').ReactNode;
 *   className?: string;
 *   triggerClassName?: string;
 *   align?: 'start' | 'center';
 *   block?: boolean;
 *   prefer?: 'below' | 'above' | 'end';
 * }} props
 */
export function CrmHoverPopover({
  children,
  title,
  content,
  className,
  triggerClassName,
  align: _align = "center",
  block = false,
  prefer = "below",
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const triggerRef = useRef(/** @type {HTMLElement | null} */ (null));
  const panelRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const popoverId = useId();
  const floatId = `crm-hover:${popoverId}`;

  const place = useCallback(
    (height = DEFAULT_EST_H) => {
      const el = triggerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const width = Math.min(DEFAULT_W, window.innerWidth - 24);
      const next = placeHoverFloat({
        id: floatId,
        anchorRect: rect,
        width,
        height,
        prefer,
      });
      setPos(next);
    },
    [floatId, prefer],
  );

  const show = useCallback(() => {
    place(DEFAULT_EST_H);
    setOpen(true);
  }, [place]);

  const hide = useCallback(() => {
    setOpen(false);
    releaseHoverFloat(floatId);
  }, [floatId]);

  useLayoutEffect(() => {
    if (!open || !panelRef.current || !triggerRef.current) return;
    const box = panelRef.current.getBoundingClientRect();
    const height = Math.max(1, Math.ceil(box.height));
    const width = Math.max(1, Math.ceil(box.width));
    updateHoverFloatSize(floatId, { width, height });
    const next = placeHoverFloat({
      id: floatId,
      anchorRect: triggerRef.current.getBoundingClientRect(),
      width,
      height,
      prefer,
    });
    setPos((prev) => (prev.top === next.top && prev.left === next.left ? prev : next));
  }, [open, content, title, floatId, prefer]);

  useEffect(() => () => releaseHoverFloat(floatId), [floatId]);

  const Wrapper = block ? "div" : "span";
  const Trigger = block ? "div" : "span";

  return (
    <Wrapper className={cn(block ? "block h-full w-full min-w-0" : "inline-flex min-w-0 max-w-full", className)}>
      <Trigger
        ref={triggerRef}
        className={cn(
          block
            ? "block h-full w-full min-w-0 cursor-help rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-outline-accent"
            : "inline-flex min-w-0 max-w-full cursor-help rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-outline-accent",
          triggerClassName,
        )}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        tabIndex={0}
        aria-describedby={open ? popoverId : undefined}
      >
        {children}
      </Trigger>
      {open && typeof document !== "undefined" ?
        createPortal(
          <div
            ref={panelRef}
            id={popoverId}
            role="tooltip"
            className="pointer-events-none fixed z-[200] w-[min(300px,calc(100vw-24px))] rounded-xl border border-border bg-canvas p-3 text-fg shadow-xl"
            style={{ top: pos.top, left: pos.left }}
          >
            {title ?
              <p className="text-[11px] font-semibold tracking-[-0.01em] text-fg">{title}</p>
            : null}
            <div className={cn(title && "mt-2")}>{content}</div>
          </div>,
          document.body,
        )
      : null}
    </Wrapper>
  );
}
