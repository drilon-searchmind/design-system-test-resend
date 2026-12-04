import Link from "next/link";

import { routes } from "@/config/routes";
import { cn } from "@/lib/utils";

/**
 * @param {{
 *   clientId: string;
 *   alerts: Array<{
 *     id: string;
 *     severity: string;
 *     title: string;
 *     body: string;
 *     age: string;
 *     client?: string | null;
 *   }>;
 *   description?: string;
 * }} props
 */
export function ClientDetailAlertsCard({ clientId, alerts }) {
  const rows = alerts.filter((a) => a.client === clientId);

  return (
    <div className="tally-panel p-4 md:p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-soft">
          Alerts
        </h2>
        <Link href={routes.pulse} className="font-sans text-[11px] font-medium text-agency-brand hover:underline">
          Pulse →
        </Link>
      </div>

      <ul className="mt-3 flex flex-col gap-2 font-sans text-[13px]">
        {rows.length === 0 ? (
          <li className="px-0.5 py-2 text-[13px] text-fg-quiet">Ingen aktive alerts</li>
        ) : (
          rows.map((a) => (
            <li
              key={a.id}
              className={cn(
                "rounded-lg px-2.5 py-2",
                a.severity === "bad" && "bg-agency-bad-soft/35",
                a.severity === "warn" && "bg-agency-warn-soft/30",
                !["bad", "warn"].includes(a.severity) && "bg-surface-muted/40",
              )}
            >
              <div className="flex flex-wrap items-center gap-2 text-[10px] text-fg-quiet">
                <span className="uppercase">{a.severity}</span>
                <span>·</span>
                <span>{a.age}</span>
              </div>
              <p className="mt-1 font-semibold text-fg">{a.title}</p>
              <p className="mt-0.5 text-fg-muted">{a.body}</p>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}
