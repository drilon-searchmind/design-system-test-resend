/** Estimat i hele og halvtimer (0,5 … 16 t). */

export const TASK_ESTIMATE_HOURS_MAX = 16;
export const TASK_ESTIMATE_HOURS_STEP = 0.5;

/** @type {number[]} */
export const TASK_ESTIMATE_HOUR_VALUES = Array.from(
  { length: Math.round(TASK_ESTIMATE_HOURS_MAX / TASK_ESTIMATE_HOURS_STEP) },
  (_, i) => (i + 1) * TASK_ESTIMATE_HOURS_STEP,
);

/**
 * @param {number} hours
 * @returns {string}
 */
export function formatTaskEstimateHoursLabel(hours) {
  const n = Number(hours);
  if (!Number.isFinite(n) || n <= 0) return "";
  const text = Number.isInteger(n) ? String(n) : String(n).replace(".", ",");
  return `${text} t`;
}

/**
 * Snapper til nærmeste halvtime inden for 0,5–16 (eller null).
 * @param {unknown} raw
 * @returns {number | null}
 */
export function snapTaskEstimateHours(raw) {
  const n = typeof raw === "number" ? raw : Number(String(raw ?? "").trim().replace(",", "."));
  if (!Number.isFinite(n) || n <= 0) return null;
  const snapped = Math.round(n / TASK_ESTIMATE_HOURS_STEP) * TASK_ESTIMATE_HOURS_STEP;
  if (snapped < TASK_ESTIMATE_HOURS_STEP) return TASK_ESTIMATE_HOURS_STEP;
  if (snapped > TASK_ESTIMATE_HOURS_MAX) return TASK_ESTIMATE_HOURS_MAX;
  return Math.round(snapped * 100) / 100;
}

/**
 * Select-options inkl. tom «ikke sat».
 * @returns {Array<{ value: string; label: string }>}
 */
export function taskEstimateHoursSelectOptions() {
  return [
    { value: "", label: "Ikke sat" },
    ...TASK_ESTIMATE_HOUR_VALUES.map((h) => ({
      value: String(h),
      label: formatTaskEstimateHoursLabel(h),
    })),
  ];
}
