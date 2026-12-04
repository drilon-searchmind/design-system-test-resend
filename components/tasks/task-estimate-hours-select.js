"use client";

import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  formatTaskEstimateHoursLabel,
  snapTaskEstimateHours,
  taskEstimateHoursSelectOptions,
} from "@/lib/crm/task-estimate-hours";
import { cn } from "@/lib/utils";

const OPTIONS = taskEstimateHoursSelectOptions();

/**
 * Vælger estimat i hele/halve timer (ingen fritekst).
 * @param {{
 *   value: string | number | null | undefined;
 *   onChange: (hours: number | null) => void;
 *   disabled?: boolean;
 *   triggerClassName?: string;
 *   'aria-label'?: string;
 * }} props
 */
export function TaskEstimateHoursSelect({
  value,
  onChange,
  disabled = false,
  triggerClassName,
  "aria-label": ariaLabel = "Estimerede timer",
}) {
  const snapped = snapTaskEstimateHours(value);
  const selectValue = snapped == null ? "" : String(snapped);
  const options =
    snapped != null && !OPTIONS.some((o) => o.value === selectValue) ?
      [...OPTIONS, { value: selectValue, label: formatTaskEstimateHoursLabel(snapped) }]
    : OPTIONS;

  return (
    <SearchableSelect
      options={options}
      value={selectValue}
      disabled={disabled}
      onChange={(next) => {
        if (!next) {
          onChange(null);
          return;
        }
        onChange(snapTaskEstimateHours(next));
      }}
      allowEmpty
      emptyOptionLabel="Ikke sat"
      searchPlaceholder="Søg timer…"
      triggerClassName={cn("bg-surface-muted tabular-nums", triggerClassName)}
      aria-label={ariaLabel}
    />
  );
}
