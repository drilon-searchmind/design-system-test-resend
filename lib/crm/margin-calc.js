/**
 * Canonical client margin (Dec 2): (retainer − timeCost) / retainer.
 * timeCost = hours × hourlyRate (default 1.200 kr/t).
 */

export const DEFAULT_HOURLY_COST_DKK = 1200;

/**
 * @param {{
 *   retainer?: number | null;
 *   hours?: number | null;
 *   hourlyRate?: number | null;
 * }} input
 * @returns {{
 *   retainer: number;
 *   hours: number;
 *   hourlyRate: number;
 *   timeCost: number;
 *   margin: number | null;
 *   budgetHours: number | null;
 *   budgetUsedPct: number | null;
 * }}
 */
export function computeClientMargin({ retainer, hours, hourlyRate }) {
  const r = typeof retainer === "number" && Number.isFinite(retainer) ? retainer : 0;
  const h = typeof hours === "number" && Number.isFinite(hours) ? Math.max(0, hours) : 0;
  const rate =
    typeof hourlyRate === "number" && Number.isFinite(hourlyRate) && hourlyRate > 0 ?
      hourlyRate
    : DEFAULT_HOURLY_COST_DKK;
  const timeCost = h * rate;
  const margin = r > 0 ? (r - timeCost) / r : null;
  const budgetHours = r > 0 && rate > 0 ? r / rate : null;
  const budgetUsedPct =
    budgetHours != null && budgetHours > 0 ? h / budgetHours : null;

  return { retainer: r, hours: h, hourlyRate: rate, timeCost, margin, budgetHours, budgetUsedPct };
}

/**
 * Prefer live calc; fall back to stored margin when retainer is missing.
 * @param {{
 *   retainer?: number | null;
 *   hoursThisMonth?: number | null;
 *   monthlyProfitMargin?: number | null;
 *   hourlyRate?: number | null;
 * }} client
 */
export function resolveClientMargin(client) {
  const live = computeClientMargin({
    retainer: client.retainer,
    hours: client.hoursThisMonth,
    hourlyRate: client.hourlyRate,
  });
  if (live.margin != null) return live;
  const stored = client.monthlyProfitMargin;
  if (typeof stored === "number" && Number.isFinite(stored)) {
    return { ...live, margin: stored > 1.5 ? stored / 100 : stored };
  }
  return live;
}

/**
 * Estimate hours from tasks — open + closed (Dec 2).
 * @param {Array<{ status?: string; estimateHours?: number | null }>} tasks
 */
export function sumTaskEstimateHours(tasks = []) {
  return tasks.reduce((sum, t) => {
    const n = t.estimateHours;
    return typeof n === "number" && Number.isFinite(n) ? sum + n : sum;
  }, 0);
}
