import { CrmAvatar } from "@/components/crm/crm-avatar";
import { cn } from "@/lib/utils";

/**
 * Assignee avatar stack for task cards.
 * 1–3: show all. More than 3: show 2 + +(n−2).
 *
 * @param {{
 *   assignees: Array<{ id: string; name: string; avatar?: string; hue?: number; image?: string }>;
 *   size?: "sm" | "md";
 *   className?: string;
 *   ringClassName?: string;
 * }} props
 */
export function TaskAssigneeAvatars({
  assignees,
  size = "md",
  className,
  ringClassName = "ring-2 ring-canvas",
}) {
  if (!Array.isArray(assignees) || assignees.length === 0) return null;

  const overflow = assignees.length > 3;
  const shown = overflow ? assignees.slice(0, 2) : assignees.slice(0, 3);
  const extra = overflow ? assignees.length - 2 : 0;

  const avatarClass =
    size === "sm" ? "size-4 text-[8px]" : "size-6 text-[9px]";
  const overflowClass =
    size === "sm" ?
      "size-4 text-[8px] font-semibold"
    : "size-6 text-[9px] font-semibold";

  return (
    <div className={cn("flex shrink-0 -space-x-1.5", className)} title={assignees.map((a) => a.name).join(", ")}>
      {shown.map((a) => (
        <CrmAvatar
          key={a.id}
          label={a.avatar ?? a.name.slice(0, 2)}
          src={a.image}
          hue={a.hue ?? 220}
          className={cn(avatarClass, ringClassName)}
        />
      ))}
      {extra > 0 ?
        <span
          className={cn(
            "relative z-[1] inline-flex items-center justify-center rounded-full border border-border bg-surface-muted text-fg-muted",
            overflowClass,
            ringClassName,
          )}
        >
          +{extra}
        </span>
      : null}
    </div>
  );
}

/**
 * @param {string[]} keys
 * @param {Array<{ id: string; name: string; avatar?: string; hue?: number; image?: string }> | Record<string, { id: string; name: string; avatar?: string; hue?: number; image?: string }>} team
 */
export function resolveTaskAssignees(keys, team) {
  if (!Array.isArray(keys) || !keys.length) return [];
  if (Array.isArray(team)) {
    const byId = Object.fromEntries(team.map((m) => [m.id, m]));
    return keys.map((id) => byId[id]).filter(Boolean);
  }
  if (team && typeof team === "object") {
    return keys.map((id) => team[id]).filter(Boolean);
  }
  return [];
}
