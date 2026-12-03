"use client";

import { createEmptyRule, opsForField } from "@/lib/crm/advanced-filter";
import { cn } from "@/lib/utils";

/**
 * Column-header control: click to add/focus a filter rule for that field (Excel/ClickUp-stil).
 *
 * @param {{
 *   fieldId: string;
 *   fields: import('@/lib/crm/advanced-filter').FilterFieldDef[];
 *   rules: import('@/lib/crm/advanced-filter').FilterRule[];
 *   onRulesChange: (rules: import('@/lib/crm/advanced-filter').FilterRule[]) => void;
 *   children: import('react').ReactNode;
 *   className?: string;
 * }} props
 */
export function DirectoryColumnFilter({
  fieldId,
  fields,
  rules,
  onRulesChange,
  children,
  className,
}) {
  const field = fields.find((f) => f.id === fieldId);
  if (!field) return <>{children}</>;

  const active = rules.some((r) => r.field === fieldId && r.op);

  const onClick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const existing = rules.find((r) => r.field === fieldId);
    if (existing) {
      // Toggle off if already the only rule for this field with empty-ish value — else keep and open by ensuring rule exists
      onRulesChange(rules);
      return;
    }
    const op = opsForField(field)[0]?.id ?? "is";
    const rule = {
      ...createEmptyRule(fieldId, "and"),
      op,
      value: field.type === "boolean" ? "true" : "",
    };
    onRulesChange([...rules, rule]);
  };

  return (
    <button
      type="button"
      onClick={onClick}
      title={`Filtrer på ${field.label}`}
      className={cn(
        "inline-flex max-w-full items-center gap-0.5 text-left font-[inherit] text-[inherit] underline-offset-2 hover:underline",
        active && "text-agency-brand underline decoration-dotted",
        className,
      )}
    >
      {children}
      <span className="text-[9px] opacity-60" aria-hidden>
        ▾
      </span>
    </button>
  );
}
