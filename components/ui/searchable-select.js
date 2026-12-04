"use client";

import { createPortal } from "react-dom";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";

import { ClientPicklistOptions } from "@/components/crm/client-picklist-options";
import { PulseIconChevronDown } from "@/components/pulse/pulse-icons";
import { cn } from "@/lib/utils";

/** Auto-enable search when option count exceeds this. */
export const SEARCHABLE_SELECT_THRESHOLD = 5;

const POPOVER_SUPPORTED =
  typeof HTMLElement !== "undefined" && typeof HTMLElement.prototype.showPopover === "function";

/**
 * @typedef {{ value: string; label: string; group?: string | null; disabled?: boolean }} SelectOption
 */

/** Group names that start collapsed until the header is clicked (or search reveals them). */

/** @param {unknown} raw @returns {SelectOption | null} */
function asOption(raw) {
  if (!raw || typeof raw !== "object") return null;
  const o = /** @type {Record<string, unknown>} */ (raw);
  const value = o.value == null && o.id != null ? o.id : o.value;
  const label = o.label == null && o.name != null ? o.name : o.label;
  if (value == null || label == null) return null;
  return {
    value: String(value),
    label: String(label),
    group: typeof o.group === "string" ? o.group : null,
    disabled: Boolean(o.disabled),
  };
}

/**
 * @param {SelectOption[]} options
 * @param {string} query
 */
function filterOptions(options, query) {
  const q = query.trim().toLowerCase();
  if (!q) return options;
  return options.filter((opt) => {
    return (
      opt.label.toLowerCase().includes(q) ||
      String(opt.group ?? "").toLowerCase().includes(q) ||
      opt.value.toLowerCase().includes(q)
    );
  });
}

/**
 * @param {SelectOption[]} options
 * @returns {({ type: "group"; name: string } | { type: "option"; option: SelectOption })[]}
 */
function buildRows(options) {
  /** @type {Map<string, SelectOption[]>} */
  const groups = new Map();
  /** @type {({ type: "group"; name: string } | { type: "option"; option: SelectOption })[]} */
  const order = [];

  for (const option of options) {
    const g = option.group?.trim();
    if (!g) {
      order.push({ type: "option", option });
      continue;
    }
    const existing = groups.get(g);
    if (existing) existing.push(option);
    else {
      groups.set(g, [option]);
      order.push({ type: "group", name: g });
    }
  }

  /** @type {typeof order} */
  const out = [];
  for (const row of order) {
    if (row.type === "option") {
      out.push(row);
      continue;
    }
    out.push(row);
    for (const option of groups.get(row.name) ?? []) {
      out.push({ type: "option", option });
    }
  }
  return out;
}

/** @param {unknown} el */
function isHtmlDialog(el) {
  return (
    typeof HTMLDialogElement !== "undefined" &&
    el instanceof HTMLDialogElement
  );
}

/** @param {HTMLElement | null} triggerEl */
function resolvePortalTarget(triggerEl) {
  if (!triggerEl || typeof document === "undefined") return document.body;
  const dialog = triggerEl.closest("dialog");
  if (isHtmlDialog(dialog) && dialog.open) return dialog;
  return document.body;
}

/**
 * @param {{
 *   options?: Array<SelectOption | Record<string, unknown>>;
 *   value?: string;
 *   onChange?: (value: string) => void;
 *   placeholder?: string;
 *   searchPlaceholder?: string;
 *   emptyLabel?: string;
 *   disabled?: boolean;
 *   className?: string;
 *   triggerClassName?: string;
 *   id?: string;
 *   name?: string;
 *   allowEmpty?: boolean;
 *   emptyOptionLabel?: string;
 *   searchThreshold?: number;
 *   formatGroupLabel?: (name: string) => string;
 *   collapsibleGroups?: string[];
 *   "aria-label"?: string;
 * }} props `collapsibleGroups` = group names that start folded; click the header to expand.
 */
export function SearchableSelect({
  options = [],
  value = "",
  onChange,
  placeholder = "Vælg…",
  searchPlaceholder = "Søg…",
  emptyLabel = "Ingen resultater",
  disabled = false,
  className,
  triggerClassName,
  id,
  name,
  allowEmpty = false,
  emptyOptionLabel = "—",
  searchThreshold = SEARCHABLE_SELECT_THRESHOLD,
  formatGroupLabel = (n) => n,
  collapsibleGroups = [],
  "aria-label": ariaLabel,
}) {
  const listId = useId();
  const triggerRef = useRef(/** @type {HTMLButtonElement | null} */ (null));
  const menuRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const searchRef = useRef(/** @type {HTMLInputElement | null} */ (null));
  const portalTargetRef = useRef(/** @type {HTMLElement | null} */ (null));

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);
  const [expandedGroups, setExpandedGroups] = useState(/** @type {Set<string>} */ (() => new Set()));
  const [portalTarget, setPortalTarget] = useState(/** @type {HTMLElement | null} */ (null));
  const [menuStyle, setMenuStyle] = useState({
    top: 0,
    left: 0,
    width: 280,
    maxHeight: 280,
    openUp: false,
    mode: /** @type {"fixed" | "absolute"} */ ("fixed"),
  });

  const safeOptions = useMemo(() => {
    /** @type {SelectOption[]} */
    const out = [];
    for (const raw of Array.isArray(options) ? options : []) {
      const opt = asOption(raw);
      if (opt) out.push(opt);
    }
    return out;
  }, [options]);

  const collapsibleSet = useMemo(
    () => new Set((Array.isArray(collapsibleGroups) ? collapsibleGroups : []).map(String)),
    [collapsibleGroups],
  );

  const useSearch = safeOptions.length + (allowEmpty ? 1 : 0) > searchThreshold;
  const stringValue = value == null ? "" : String(value);

  const selected = useMemo(
    () => safeOptions.find((o) => o.value === stringValue) ?? null,
    [safeOptions, stringValue],
  );

  const filtered = useMemo(() => filterOptions(safeOptions, query), [safeOptions, query]);
  const rows = useMemo(() => buildRows(filtered), [filtered]);

  const groupCounts = useMemo(() => {
    /** @type {Map<string, number>} */
    const map = new Map();
    for (const opt of filtered) {
      const g = opt.group?.trim();
      if (!g) continue;
      map.set(g, (map.get(g) ?? 0) + 1);
    }
    return map;
  }, [filtered]);

  // Keep the selected option's collapsible group open so the current value stays visible.
  useEffect(() => {
    const g = selected?.group?.trim();
    if (!g || !collapsibleSet.has(g)) return;
    setExpandedGroups((prev) => {
      if (prev.has(g)) return prev;
      const next = new Set(prev);
      next.add(g);
      return next;
    });
  }, [selected, collapsibleSet]);

  const searching = Boolean(query.trim());

  const visibleRows = useMemo(() => {
    if (searching || collapsibleSet.size === 0) return rows;
    /** @type {typeof rows} */
    const out = [];
    let hideOptions = false;
    for (const row of rows) {
      if (row.type === "group") {
        hideOptions = collapsibleSet.has(row.name) && !expandedGroups.has(row.name);
        out.push(row);
        continue;
      }
      if (hideOptions) continue;
      out.push(row);
    }
    return out;
  }, [rows, searching, collapsibleSet, expandedGroups]);

  const flatOptions = useMemo(() => {
    /** @type {SelectOption[]} */
    const list = [];
    if (allowEmpty && !query.trim()) list.push({ value: "", label: emptyOptionLabel });
    for (const row of visibleRows) {
      if (row.type === "option" && !row.option.disabled) list.push(row.option);
    }
    return list;
  }, [allowEmpty, emptyOptionLabel, query, visibleRows]);

  const useDialogPortal = !POPOVER_SUPPORTED && isHtmlDialog(portalTarget);

  const updateMenuPosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el || typeof window === "undefined") return;
    const rect = el.getBoundingClientRect();
    const width = Math.max(rect.width, 160);
    const spaceBelow = window.innerHeight - rect.bottom - 8;
    const spaceAbove = rect.top - 8;
    const openUp = spaceBelow < 220 && spaceAbove > spaceBelow;
    const maxHeight = Math.min(280, Math.max(160, openUp ? spaceAbove : spaceBelow));

    if (useDialogPortal) {
      const container = portalTargetRef.current;
      if (!isHtmlDialog(container)) return;
      const dialogRect = container.getBoundingClientRect();
      setMenuStyle({
        top: openUp ? rect.top - dialogRect.top - 4 : rect.bottom - dialogRect.top + 4,
        left: Math.max(8, Math.min(rect.left - dialogRect.left, dialogRect.width - width - 8)),
        width,
        maxHeight,
        openUp,
        mode: "absolute",
      });
      return;
    }

    setMenuStyle({
      top: openUp ? rect.top - 4 : rect.bottom + 4,
      left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
      width,
      maxHeight,
      openUp,
      mode: "fixed",
    });
  }, [useDialogPortal]);

  const closeMenu = useCallback(() => {
    setOpen(false);
    setQuery("");
    const menu = menuRef.current;
    if (POPOVER_SUPPORTED && menu?.matches?.(":popover-open")) {
      try {
        menu.hidePopover();
      } catch {
        /* ignore */
      }
    }
    portalTargetRef.current = null;
    setPortalTarget(null);
  }, []);

  const openMenu = useCallback(() => {
    if (disabled) return;
    if (!POPOVER_SUPPORTED) {
      const target = resolvePortalTarget(triggerRef.current);
      portalTargetRef.current = target;
      setPortalTarget(target);
    }
    setQuery("");
    setHighlight(0);
    setOpen(true);
    queueMicrotask(() => {
      updateMenuPosition();
      const menu = menuRef.current;
      if (POPOVER_SUPPORTED && menu && !menu.matches(":popover-open")) {
        try {
          menu.showPopover();
        } catch {
          /* ignore */
        }
      }
      searchRef.current?.focus();
    });
  }, [disabled, updateMenuPosition]);

  useEffect(() => {
    if (!open) return;

    updateMenuPosition();
    const menu = menuRef.current;
    if (POPOVER_SUPPORTED && menu && !menu.matches(":popover-open")) {
      try {
        menu.showPopover();
      } catch {
        /* ignore */
      }
    }

    const focusTimer = window.setTimeout(() => searchRef.current?.focus(), 0);

    /** @param {MouseEvent} e */
    function onDoc(e) {
      const t = e.target;
      if (!(t instanceof Node)) return;
      if (triggerRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      closeMenu();
    }

    /** @param {Event} e */
    function onScroll(e) {
      const t = e.target;
      if (t instanceof Node && menuRef.current?.contains(t)) return;
      updateMenuPosition();
    }

    document.addEventListener("mousedown", onDoc);
    window.addEventListener("resize", updateMenuPosition);
    window.addEventListener("scroll", onScroll, true);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("mousedown", onDoc);
      window.removeEventListener("resize", updateMenuPosition);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open, closeMenu, updateMenuPosition]);

  useEffect(() => {
    if (!open) return;
    setHighlight(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    const el = menuRef.current?.querySelector(`[data-opt-index="${highlight}"]`);
    if (el instanceof HTMLElement) el.scrollIntoView({ block: "nearest" });
  }, [highlight, open]);

  /** @param {string} next */
  function commit(next) {
    onChange?.(next);
    closeMenu();
  }

  if (!useSearch) {
    return (
      <div className={cn("relative", className)}>
        {name ? <input type="hidden" name={name} value={stringValue} /> : null}
        <select
          id={id}
          aria-label={ariaLabel}
          disabled={disabled}
          value={stringValue}
          onChange={(e) => onChange?.(e.target.value)}
          className={cn(
            "h-9 w-full appearance-none rounded-lg border border-border bg-canvas py-2 pl-3 pr-9",
            "text-[13px] text-fg outline-none transition-colors",
            "focus-visible:border-agency-brand-border focus-visible:ring-2 focus-visible:ring-agency-brand/35",
            "disabled:cursor-not-allowed disabled:opacity-50",
            triggerClassName,
          )}
        >
          {allowEmpty ? <option value="">{emptyOptionLabel || placeholder}</option> : null}
          <ClientPicklistOptions items={safeOptions} />
        </select>
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-fg-quiet">
          <PulseIconChevronDown size={12} />
        </span>
      </div>
    );
  }

  const displayLabel =
    selected?.label ??
    (stringValue === "" ? (allowEmpty ? emptyOptionLabel : placeholder) : stringValue);

  const menuNode = open ? (
    <div
      ref={menuRef}
      popover={POPOVER_SUPPORTED ? "manual" : undefined}
      role="presentation"
      style={{
        top: menuStyle.top,
        left: menuStyle.left,
        width: menuStyle.width,
        maxHeight: menuStyle.maxHeight,
        margin: 0,
        transform: menuStyle.openUp ? "translateY(-100%)" : undefined,
      }}
      className={cn(
        "overflow-hidden rounded-lg border border-border bg-canvas",
        "shadow-[0_12px_40px_rgb(0_0_0_/_0.28)]",
        menuStyle.mode === "absolute" ? "absolute z-[200]" : "fixed z-[200]",
      )}
    >
      <div className="border-b border-border p-2">
        <input
          ref={searchRef}
          type="text"
          value={query}
          placeholder={searchPlaceholder}
          autoComplete="off"
          spellCheck={false}
          aria-autocomplete="list"
          aria-controls={listId}
          className={cn(
            "h-8 w-full rounded-md border border-border bg-surface-muted px-2.5",
            "text-[13px] text-fg outline-none placeholder:text-fg-quiet",
            "focus-visible:border-agency-brand-border focus-visible:ring-2 focus-visible:ring-agency-brand/35",
          )}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              closeMenu();
              return;
            }
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setHighlight((i) => Math.min(i + 1, Math.max(flatOptions.length - 1, 0)));
              return;
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              setHighlight((i) => Math.max(i - 1, 0));
              return;
            }
            if (e.key === "Enter") {
              e.preventDefault();
              const opt = flatOptions[highlight];
              if (opt) commit(opt.value);
            }
          }}
        />
      </div>

      <div
        id={listId}
        role="listbox"
        aria-label={ariaLabel || placeholder}
        className="overflow-y-auto py-1"
        style={{ maxHeight: Math.max(80, menuStyle.maxHeight - 52) }}
      >
        {filtered.length === 0 ?
          <p className="px-3 py-2.5 font-sans text-[12px] text-fg-muted">{emptyLabel}</p>
        : null}

        {allowEmpty && !query.trim() ?
          <button
            type="button"
            role="option"
            data-opt-index={0}
            aria-selected={stringValue === ""}
            className={cn(
              "flex w-full items-center px-3 py-2 text-left font-sans text-[13px]",
              stringValue === "" ? "bg-agency-brand-soft text-agency-brand" : "text-fg-muted hover:bg-surface-muted",
              highlight === 0 && stringValue !== "" && "bg-surface-muted",
            )}
            onMouseEnter={() => setHighlight(0)}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => commit("")}
          >
            {emptyOptionLabel}
          </button>
        : null}

        {visibleRows.map((row) => {
          if (row.type === "group") {
            const isCollapsible = collapsibleSet.has(row.name);
            const count = groupCounts.get(row.name) ?? 0;
            const isExpanded = searching || expandedGroups.has(row.name);
            if (isCollapsible) {
              return (
                <button
                  key={`g-${row.name}`}
                  type="button"
                  aria-expanded={isExpanded}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 px-3 pb-1.5 pt-2",
                    "font-sans text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-quiet",
                    "hover:text-fg-muted",
                  )}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setExpandedGroups((prev) => {
                      const next = new Set(prev);
                      if (next.has(row.name)) next.delete(row.name);
                      else next.add(row.name);
                      return next;
                    });
                  }}
                >
                  <span>
                    {formatGroupLabel(row.name)}
                    {count > 0 ? ` · ${count}` : ""}
                  </span>
                  <PulseIconChevronDown
                    size={10}
                    className={cn("shrink-0 transition-transform", isExpanded && "rotate-180")}
                  />
                </button>
              );
            }
            return (
              <div
                key={`g-${row.name}`}
                className="px-3 pb-1 pt-2 font-sans text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-quiet"
              >
                {formatGroupLabel(row.name)}
              </div>
            );
          }

          const opt = row.option;
          const flatIndex = flatOptions.findIndex((o) => o.value === opt.value);
          const active = opt.value === stringValue;
          const hi = flatIndex === highlight;

          return (
            <button
              key={opt.value}
              type="button"
              role="option"
              data-opt-index={flatIndex}
              aria-selected={active}
              disabled={opt.disabled}
              className={cn(
                "flex w-full items-center px-3 py-2 text-left font-sans text-[13px]",
                active ? "bg-agency-brand-soft text-agency-brand" : "text-fg hover:bg-surface-muted",
                hi && !active && "bg-surface-muted",
                opt.disabled && "cursor-not-allowed opacity-45",
              )}
              onMouseEnter={() => {
                if (flatIndex >= 0) setHighlight(flatIndex);
              }}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                if (!opt.disabled) commit(opt.value);
              }}
            >
              <span className="truncate">{opt.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  ) : null;

  return (
    <div className={cn("relative", className)}>
      {name ? <input type="hidden" name={name} value={stringValue} /> : null}
      <button
        ref={triggerRef}
        type="button"
        id={id}
        disabled={disabled}
        aria-label={ariaLabel || placeholder}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        className={cn(
          "flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-border bg-canvas py-2 pl-3 pr-2.5",
          "text-left text-[13px] outline-none transition-colors",
          "focus-visible:border-agency-brand-border focus-visible:ring-2 focus-visible:ring-agency-brand/35",
          "disabled:cursor-not-allowed disabled:opacity-50",
          open && "border-agency-brand-border",
          triggerClassName,
        )}
        onClick={() => {
          if (disabled) return;
          if (open) closeMenu();
          else openMenu();
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (!open) openMenu();
          }
        }}
      >
        <span
          className={cn(
            "min-w-0 flex-1 truncate",
            !selected && stringValue === "" ? "text-fg-muted" : "text-fg",
          )}
        >
          {displayLabel}
        </span>
        <PulseIconChevronDown size={12} className="shrink-0 text-fg-quiet" />
      </button>

      {menuNode ?
        POPOVER_SUPPORTED ? menuNode
        : portalTarget ? createPortal(menuNode, portalTarget)
        : null
      : null}
    </div>
  );
}
