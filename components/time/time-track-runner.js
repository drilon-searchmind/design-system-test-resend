"use client";

import { annotateClientsWithGroups } from "@/lib/crm/client-groups";
import { useCallback, useEffect, useMemo, useState } from "react";

import { useDataSource } from "@/components/crm/use-data-source";
import { useTimerModal } from "@/components/crm/timer-modal-context";
import { PulseSegmentedControl } from "@/components/pulse/pulse-segmented-control";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { databaseApiQuery } from "@/lib/crm/database-api-query";
import { emitTimerSessionChanged, TIMER_SESSION_CHANGED_EVENT } from "@/lib/crm/timer-session-events";
import { CLIENTS, TASKS } from "@/lib/crm/static-data";
import { cn } from "@/lib/utils";

const fieldLabel =
  "text-[11px] font-medium tracking-wide text-fg-muted";

const fieldControl = cn(
  "h-9 w-full rounded-lg border border-border bg-canvas px-3",
  "text-[13px] text-fg outline-none transition-colors",
  "focus-visible:border-agency-brand-border focus-visible:ring-2 focus-visible:ring-agency-brand/35",
);

const primaryBtn = cn(
  "inline-flex h-9 items-center justify-center rounded-full bg-agency-brand px-5",
  "font-sans text-[12px] font-semibold text-white transition-colors",
  "hover:bg-agency-brand-hover disabled:cursor-not-allowed disabled:opacity-45",
);

const stopBtn = cn(
  "inline-flex h-9 items-center justify-center rounded-full border border-agency-bad-border",
  "bg-agency-bad-soft px-5 font-sans text-[12px] font-semibold text-agency-bad",
  "transition-colors hover:bg-agency-bad-soft/80 disabled:cursor-not-allowed disabled:opacity-45",
);

function elapsedSeconds(startedAt) {
  if (!startedAt) return 0;
  const t = new Date(startedAt).getTime();
  if (Number.isNaN(t)) return 0;
  return Math.max(0, Math.floor((Date.now() - t) / 1000));
}

function formatHms(totalSec) {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return `${h}:${pad(m)}:${pad(s)}`;
}

function isoTodayLocal() {
  const d = new Date();
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${mo}-${dd}`;
}

/** @param {string} raw */
function parseDurationMinutes(raw) {
  const s = String(raw ?? "").trim().toLowerCase();
  if (!s) return null;

  if (/^\d+$/.test(s)) {
    const n = Number.parseInt(s, 10);
    if (Number.isFinite(n) && n > 0) return n;
  }

  const hourMatch = s.match(/^(\d+(?:[.,]\d+)?)\s*(?:t|time|timer|h|hr|hours?)$/);
  if (hourMatch) {
    const h = Number.parseFloat(hourMatch[1].replace(",", "."));
    if (Number.isFinite(h) && h > 0) return Math.round(h * 60);
  }

  const minMatch = s.match(/^(\d+)\s*(?:m|min|mins?|minutter?)$/);
  if (minMatch) {
    const m = Number.parseInt(minMatch[1], 10);
    if (Number.isFinite(m) && m > 0) return m;
  }

  const combo = s.match(/^(\d+)\s*(?:t|time|timer|h)\s*(\d+)\s*(?:m|min)?$/);
  if (combo) {
    const h = Number.parseInt(combo[1], 10);
    const m = Number.parseInt(combo[2], 10);
    if (Number.isFinite(h) && Number.isFinite(m) && h >= 0 && m > 0) return h * 60 + m;
  }

  return null;
}

const MANUAL_PRESETS = [
  { label: "15 min", minutes: 15 },
  { label: "30 min", minutes: 30 },
  { label: "45 min", minutes: 45 },
  { label: "1 time", minutes: 60 },
  { label: "1,5 time", minutes: 90 },
  { label: "2 timer", minutes: 120 },
];

/** @typedef {{
 *   value: string;
 *   label: string;
 *   clientSlug?: string;
 *   billable?: boolean;
 *   status?: string;
 *   done?: boolean;
 *   mine?: boolean;
 * }} TaskPick */

const TASK_GROUP_MINE = "Mine opgaver";
const TASK_GROUP_OPEN = "Åbne opgaver";
const TASK_GROUP_DONE = "Lukkede opgaver";
const TASK_COLLAPSIBLE_GROUPS = [TASK_GROUP_DONE];

/**
 * @param {TaskPick[]} tasks
 * @returns {Array<{ value: string; label: string; group?: string }>}
 */
function buildGroupedTaskOptions(tasks) {
  const mine = [];
  const open = [];
  const done = [];
  for (const t of tasks) {
    const row = { value: t.value, label: t.label };
    if (t.done) done.push(row);
    else if (t.mine) mine.push(row);
    else open.push(row);
  }
  const byLabel = (a, b) => a.label.localeCompare(b.label, "da");
  mine.sort(byLabel);
  open.sort(byLabel);
  done.sort(byLabel);

  /** @type {Array<{ value: string; label: string; group?: string }>} */
  const out = [];
  for (const t of mine) out.push({ ...t, group: TASK_GROUP_MINE });
  for (const t of open) out.push({ ...t, group: mine.length ? TASK_GROUP_OPEN : undefined });
  // Always group lukkede so they can collapse behind a fold-out.
  for (const t of done) out.push({ ...t, group: TASK_GROUP_DONE });
  return out;
}

export function TimeTrackRunner() {
  const dataSource = useDataSource();
  const { launchOptions, open: modalOpen, closeTimer } = useTimerModal();
  const isDb = dataSource === "database";

  const [trackMode, setTrackMode] = useState("timer");
  const [clientSlug, setClientSlug] = useState("");
  const [taskKey, setTaskKey] = useState("");
  const [description, setDescription] = useState("");
  const [billable, setBillable] = useState("yes");
  const [workedDate, setWorkedDate] = useState(isoTodayLocal);
  const [durationInput, setDurationInput] = useState("");
  const [active, setActive] = useState(null);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState(/** @type {string | null} */ (null));
  const [tick, setTick] = useState(0);
  const [clientsPick, setClientsPick] = useState(/** @type {{ value: string; label: string }[]} */ ([]));
  const [tasksPick, setTasksPick] = useState(/** @type {TaskPick[]} */ ([]));
  const [canStartTimer, setCanStartTimer] = useState(true);

  useEffect(() => {
    if (!isDb) {
      setClientSlug(CLIENTS[0]?.id ?? "");
      setTaskKey("");
    }
  }, [isDb]);

  useEffect(() => {
    if (!modalOpen || !launchOptions) return;
    if (typeof launchOptions.clientSlug === "string" && launchOptions.clientSlug.trim()) {
      setClientSlug(launchOptions.clientSlug.trim());
    }
    if (typeof launchOptions.taskKey === "string") {
      setTaskKey(launchOptions.taskKey.trim());
    }
    if (launchOptions.trackMode === "manual" || launchOptions.trackMode === "timer") {
      setTrackMode(launchOptions.trackMode);
    }
    if (launchOptions.trackMode === "manual") {
      setDurationInput("");
      setBanner(null);
    }
    if (typeof launchOptions.billable === "boolean") {
      setBillable(launchOptions.billable ? "yes" : "no");
    }
  }, [launchOptions, modalOpen]);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/timer", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setActive(null);
        setBanner(typeof data?.error === "string" ? data.error : "Kunne ikke hente timer");
        emitTimerSessionChanged();
        return;
      }
      setBanner(null);
      setActive(data.active ?? null);
      setCanStartTimer(data.canStartTimer !== false);

      if (isDb) {
        const cp = Array.isArray(data.clientsPicklist) ? data.clientsPicklist : [];
        const tp = Array.isArray(data.tasksPicklist) ? data.tasksPicklist : [];
        setClientsPick(cp);
        setTasksPick(tp);
        setClientSlug((prev) => {
          if (prev && cp.some((c) => c.value === prev)) return prev;
          return cp[0]?.value ?? "";
        });
      }
    } catch {
      setBanner("Netværksfejl");
    }
  }, [isDb]);

  useEffect(() => {
    queueMicrotask(() => {
      void refresh();
    });
  }, [refresh]);

  useEffect(() => {
    const onChanged = () => {
      void refresh();
    };
    window.addEventListener(TIMER_SESSION_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(TIMER_SESSION_CHANGED_EVENT, onChanged);
  }, [refresh]);

  useEffect(() => {
    if (!modalOpen) return;
    void refresh();
  }, [modalOpen, refresh]);

  useEffect(() => {
    if (!taskKey.trim()) return;
    const row = tasksPick.find((t) => t.value === taskKey);
    if (row && typeof row.billable === "boolean") {
      setBillable(row.billable ? "yes" : "no");
    }
  }, [taskKey, tasksPick]);

  useEffect(() => {
    const id = setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, []);

  const clientOptions = useMemo(() => {
    if (isDb) return clientsPick;
    return annotateClientsWithGroups(CLIENTS).map((c) => ({
      value: c.id,
      label: c.name,
      group: c.groupName,
    }));
  }, [isDb, clientsPick]);

  const tasksForClient = useMemo(() => {
    if (isDb) {
      return tasksPick.filter((t) => !clientSlug || !t.clientSlug || t.clientSlug === clientSlug);
    }
    return TASKS.filter((t) => t.clientId === clientSlug).map((t) => ({
      value: t.id,
      label: t.title,
      clientSlug: t.clientId,
      billable: true,
      done: t.status === "done" || t.status === "cancelled",
      mine: false,
      status: t.status,
    }));
  }, [isDb, clientSlug, tasksPick]);

  const secs = elapsedSeconds(active?.startedAt ?? null);
  void tick;

  const running = Boolean(active?.startedAt);
  const noClients = clientOptions.length === 0;
  const startBlocked = !canStartTimer || noClients;
  const manualMode = trackMode === "manual";
  /** Timer mode locks fields while counting; manual entry stays editable. */
  const timerFieldsLocked = running && !manualMode;
  const parsedMinutes = useMemo(() => parseDurationMinutes(durationInput), [durationInput]);

  async function handleStart(e) {
    e.preventDefault();
    if (!clientSlug) return;
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch("/api/timer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "start",
          clientSlug,
          taskKey: taskKey || undefined,
          description,
          billable: billable === "yes",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner(data?.error ?? "Kunne ikke starte");
        return;
      }
      setActive(data.active ?? null);
      emitTimerSessionChanged();
    } finally {
      setBusy(false);
    }
  }

  async function handleStop() {
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch("/api/timer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "stop" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner(data?.error ?? "Kunne ikke stoppe");
        return;
      }
      setActive(null);
      emitTimerSessionChanged();
      setBanner(`Gemt · ${data.durationMinutes ?? "?"} min`);
      setTimeout(() => setBanner(null), 4500);
    } finally {
      setBusy(false);
    }
  }

  async function handleManualSave(e) {
    e.preventDefault();
    if (!isDb) {
      setBanner("Manuel tid kræver Database-tilstand");
      return;
    }
    if (!canStartTimer) {
      setBanner("Log ind for at registrere tid");
      return;
    }
    if (billable === "yes" && !clientSlug) {
      setBanner("Vælg kunde");
      return;
    }
    const mins = parsedMinutes;
    if (!mins || mins <= 0) {
      setBanner("Angiv varighed — fx 30, 60 eller «1 time»");
      return;
    }

    setBusy(true);
    setBanner(null);
    try {
      /** @type {Record<string, unknown>} */
      const body = {
        workedDate,
        durationMinutes: mins,
        description,
        billable: billable === "yes",
      };
      if (billable === "yes" && clientSlug) body.clientSlug = clientSlug;
      if (taskKey) body.taskKey = taskKey;

      const qs = databaseApiQuery();
      const res = await fetch(`/api/time-entries?${qs}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner(typeof data?.error === "string" ? data.error : "Kunne ikke gemme");
        return;
      }
      emitTimerSessionChanged();
      setDurationInput("");
      closeTimer();
    } catch {
      setBanner("Netværksfejl");
    } finally {
      setBusy(false);
    }
  }

  const formDisabled = timerFieldsLocked || busy;

  const taskOptions = useMemo(() => buildGroupedTaskOptions(tasksForClient), [tasksForClient]);

  return (
    <div className="flex flex-col gap-5">
      <PulseSegmentedControl
        size="sm"
        className="w-full [&>button]:flex-1 [&>button]:justify-center"
        active={trackMode}
        onChange={(id) => {
          setTrackMode(id);
          setBanner(null);
        }}
        tabs={[
          { id: "timer", label: "Timer" },
          { id: "manual", label: "Manuel" },
        ]}
      />

      {!manualMode ?
        <div className="flex flex-col items-center gap-3 py-1">
          <p
            className={cn(
              "font-mono text-[40px] font-medium leading-none tracking-tight tabular-nums",
              running ? "text-fg" : "text-fg-quiet",
            )}
          >
            {formatHms(secs)}
          </p>
          {running ?
            <p className="max-w-full truncate text-center font-sans text-[12px] text-fg-muted">
              <span className="font-medium text-fg">{active?.clientName}</span>
              {active?.taskTitle ?
                <span className="text-fg-quiet"> · {active.taskTitle}</span>
              : null}
            </p>
          : (
            <p className="text-center font-sans text-[12px] text-fg-muted">
              Vælg kunde og start
            </p>
          )}
          {running ?
            <button type="button" disabled={busy} onClick={() => void handleStop()} className={stopBtn}>
              Stop & gem
            </button>
          : (
            <button
              type="button"
              disabled={busy || !clientSlug || startBlocked}
              onClick={(e) => void handleStart(e)}
              className={primaryBtn}
            >
              Start timer
            </button>
          )}
        </div>
      : null}

      {manualMode && running ?
        <p className="rounded-lg border border-agency-warn-border/60 bg-agency-warn-soft/40 px-3 py-2 font-sans text-[11px] text-agency-warn">
          En timer kører stadig — manuel log påvirker den ikke.
        </p>
      : null}

      <fieldset className="flex flex-col gap-3.5 border-0 p-0" disabled={formDisabled}>
        {banner ?
          <div className="rounded-lg border border-border bg-surface-muted px-3 py-2 font-sans text-[12px] text-fg-muted">
            {banner}
          </div>
        : null}

        {manualMode && !isDb ?
          <p className="font-sans text-[12px] text-fg-muted">
            Manuel registrering kræver Database-tilstand.
          </p>
        : null}

        {isDb && !canStartTimer && !running ?
          <p className="font-sans text-[12px] text-fg-muted">
            Log ind for at registrere tid.
          </p>
        : null}

        {isDb && !canStartTimer && running && manualMode ?
          <p className="font-sans text-[12px] text-fg-muted">
            Log ind for at gemme manuel tid.
          </p>
        : null}

        {isDb && canStartTimer && noClients && !timerFieldsLocked && billable === "yes" ?
          <p className="font-sans text-[12px] text-fg-muted">
            Ingen kunder endnu — importér kunder før billable tid.
          </p>
        : null}

        {manualMode && isDb ?
          <>
            <label className="flex flex-col gap-1.5">
              <span className={fieldLabel}>Dato</span>
              <input
                type="date"
                value={workedDate}
                onChange={(e) => setWorkedDate(e.target.value.slice(0, 10))}
                className={fieldControl}
              />
            </label>

            <div className="flex flex-col gap-1.5">
              <span className={fieldLabel}>Varighed</span>
              <div className="flex flex-wrap gap-1.5">
                {MANUAL_PRESETS.map((p) => (
                  <button
                    key={p.minutes}
                    type="button"
                    onClick={() => setDurationInput(String(p.minutes))}
                    className={cn(
                      "inline-flex h-7 items-center rounded-md px-2.5 font-sans text-[11px] font-medium transition-colors",
                      parsedMinutes === p.minutes ?
                        "bg-agency-brand text-white"
                      : "bg-surface-muted text-fg-muted hover:bg-surface-muted-strong hover:text-fg",
                    )}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={durationInput}
                onChange={(e) => setDurationInput(e.target.value)}
                placeholder="Fx 45, 90 eller 1 time"
                className={cn(fieldControl, "tabular-nums")}
              />
              {parsedMinutes ?
                <span className="font-sans text-[11px] text-fg-quiet">
                  {parsedMinutes} min
                  {parsedMinutes >= 60 ?
                    ` · ${Math.floor(parsedMinutes / 60)} t${parsedMinutes % 60 ? ` ${parsedMinutes % 60} min` : ""}`
                  : null}
                </span>
              : durationInput.trim() ?
                <span className="font-sans text-[11px] text-agency-warn">
                  Ugyldig varighed — prøv fx 30 eller 1 time
                </span>
              : null}
            </div>
          </>
        : null}

        <label className="flex flex-col gap-1.5">
          <span className={fieldLabel}>
            Kunde{billable === "yes" ? " *" : ""}
          </span>
          <SearchableSelect
            options={clientOptions}
            value={clientSlug}
            onChange={(next) => {
              setClientSlug(next);
              setTaskKey("");
            }}
            disabled={noClients || (manualMode && billable === "no")}
            allowEmpty={noClients}
            emptyOptionLabel="— Ingen kunder —"
            placeholder="Vælg kunde…"
            searchPlaceholder="Søg kunde…"
            formatGroupLabel={(name) => `Kundegruppe · ${name}`}
            aria-label="Kunde"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className={fieldLabel}>Opgave</span>
          <SearchableSelect
            options={taskOptions}
            value={taskKey}
            onChange={setTaskKey}
            disabled={noClients && billable === "yes"}
            allowEmpty
            emptyOptionLabel="Ingen opgave"
            placeholder="Vælg opgave…"
            searchPlaceholder="Søg opgave…"
            collapsibleGroups={TASK_COLLAPSIBLE_GROUPS}
            aria-label="Opgave"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className={fieldLabel}>Note</span>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            placeholder="Valgfri note"
            className={cn(
              "w-full resize-y rounded-lg border border-border bg-canvas px-3 py-2",
              "text-[13px] text-fg outline-none transition-colors",
              "focus-visible:border-agency-brand-border focus-visible:ring-2 focus-visible:ring-agency-brand/35",
            )}
          />
        </label>

        <div>
          <span className={cn(fieldLabel, "mb-1.5 block")}>Fakturerbar</span>
          <PulseSegmentedControl
            size="sm"
            active={billable}
            onChange={setBillable}
            tabs={[
              { id: "yes", label: "Ja" },
              { id: "no", label: "Intern" },
            ]}
          />
        </div>

        {manualMode && isDb ?
          <button
            type="button"
            disabled={busy || !canStartTimer || (billable === "yes" && !clientSlug) || !parsedMinutes}
            onClick={(e) => void handleManualSave(e)}
            className={cn(primaryBtn, "mt-1 w-full")}
          >
            {busy ? "Gemmer…" : "Gem tid"}
          </button>
        : null}
      </fieldset>
    </div>
  );
}
