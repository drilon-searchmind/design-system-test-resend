"use client";

import { useEffect, useId, useMemo, useState } from "react";

import { cn } from "@/lib/utils";

const STORAGE_PREFIX = "crm:client-alerts-resolved:v1:";

/**
 * @param {string} clientId
 * @returns {string[]}
 */
function readResolved(clientId) {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${clientId}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/**
 * @param {string} clientId
 * @param {string[]} ids
 */
function writeResolved(clientId, ids) {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${clientId}`, JSON.stringify(ids));
  } catch {
    // ignore quota / private mode
  }
}

/**
 * Header-lampe for kunde-alerts. WIP: resolve gemmes lokalt indtil alert-API findes.
 *
 * @param {{
 *   clientId: string;
 *   alerts?: Array<{
 *     id: string;
 *     severity?: string;
 *     title: string;
 *     body?: string;
 *     age?: string;
 *     client?: string | null;
 *   }>;
 * }} props
 */
export function ClientDetailAlertLamp({ clientId, alerts = [] }) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [resolvedIds, setResolvedIds] = useState(/** @type {string[]} */ ([]));

  useEffect(() => {
    setResolvedIds(readResolved(clientId));
  }, [clientId]);

  const forClient = useMemo(
    () => alerts.filter((a) => !a.client || a.client === clientId),
    [alerts, clientId],
  );

  const active = useMemo(
    () => forClient.filter((a) => !resolvedIds.includes(a.id)),
    [forClient, resolvedIds],
  );

  const hasAlert = active.length > 0;
  const isWip = true;

  const resolveOne = (id) => {
    setResolvedIds((prev) => {
      const next = prev.includes(id) ? prev : [...prev, id];
      writeResolved(clientId, next);
      return next;
    });
  };

  const resolveAll = () => {
    const next = [...new Set([...resolvedIds, ...active.map((a) => a.id)])];
    setResolvedIds(next);
    writeResolved(clientId, next);
    setOpen(false);
  };

  return (
    <div
      className="relative"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        title={hasAlert ? `${active.length} aktiv alert` : "Ingen aktive alerts"}
        className={cn(
          "relative inline-flex size-9 items-center justify-center rounded-full border transition-colors",
          hasAlert ?
            "border-agency-bad-border bg-agency-bad-soft text-agency-bad hover:bg-agency-bad-soft/80"
          : "border-agency-ok-border bg-agency-ok-soft text-agency-ok hover:bg-agency-ok-soft/80",
        )}
        onClick={() => setOpen((v) => !v)}
      >
        <span
          className={cn(
            "size-2.5 rounded-full",
            hasAlert ? "bg-agency-bad shadow-[0_0_8px_var(--agency-bad)]" : "bg-agency-ok shadow-[0_0_8px_var(--agency-ok)]",
          )}
          aria-hidden
        />
        <span className="sr-only">{hasAlert ? "Alerts" : "Alt OK"}</span>
        {isWip ?
          <span className="absolute -right-1 -top-1 rounded bg-surface-muted px-1 font-sans text-[8px] font-bold uppercase tracking-wide text-fg-quiet ring-1 ring-border">
            WIP
          </span>
        : null}
      </button>

      {open ?
        <div
          id={panelId}
          role="dialog"
          aria-label="Kunde-alerts"
          className="absolute right-0 top-full z-40 mt-2 w-[min(100vw-2rem,300px)] rounded-xl border border-border bg-surface-card p-3 shadow-lg"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.06em] text-fg-soft">
              Alerts
            </p>
            <span className="rounded-md border border-border px-1.5 py-0.5 font-sans text-[9px] font-semibold uppercase text-fg-quiet">
              WIP
            </span>
          </div>
          <p className="mt-1 font-sans text-[11px] text-fg-quiet">
            Resolve gemmes lokalt indtil alert-systemet er koblet på.
          </p>

          {active.length === 0 ?
            <p className="mt-3 font-sans text-[13px] text-fg-muted">Ingen aktive alerts — alt ser godt ud.</p>
          : (
            <ul className="mt-3 flex max-h-56 flex-col gap-2 overflow-y-auto">
              {active.map((a) => (
                <li
                  key={a.id}
                  className={cn(
                    "rounded-lg px-2.5 py-2",
                    a.severity === "bad" && "bg-agency-bad-soft/40",
                    a.severity === "warn" && "bg-agency-warn-soft/35",
                    a.severity !== "bad" && a.severity !== "warn" && "bg-surface-muted/50",
                  )}
                >
                  <p className="font-sans text-[12px] font-semibold text-fg">{a.title}</p>
                  {a.body ?
                    <p className="mt-0.5 font-sans text-[11px] text-fg-muted">{a.body}</p>
                  : null}
                  <button
                    type="button"
                    onClick={() => resolveOne(a.id)}
                    className="mt-2 inline-flex h-7 items-center rounded-md border border-border bg-surface-card px-2 font-sans text-[11px] font-semibold text-fg hover:bg-surface-muted"
                  >
                    Resolved
                  </button>
                </li>
              ))}
            </ul>
          )}

          {active.length > 1 ?
            <button
              type="button"
              onClick={resolveAll}
              className="mt-3 w-full rounded-md border border-agency-ok-border bg-agency-ok-soft px-2 py-1.5 font-sans text-[11px] font-semibold text-agency-ok"
            >
              Resolve alle
            </button>
          : null}
        </div>
      : null}
    </div>
  );
}
