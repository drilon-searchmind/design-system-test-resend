/**
 * Add N weekdays (Mon–Fri) to a calendar date. Skips Saturday/Sunday.
 * @param {Date | string} from
 * @param {number} weekdays
 * @returns {Date}
 */
export function addBusinessDays(from, weekdays) {
  const d = from instanceof Date ? new Date(from.getTime()) : new Date(String(from));
  if (Number.isNaN(d.getTime())) return new Date();
  d.setHours(12, 0, 0, 0);
  let left = Math.max(0, Math.round(Number(weekdays) || 0));
  while (left > 0) {
    d.setDate(d.getDate() + 1);
    const day = d.getDay();
    if (day !== 0 && day !== 6) left -= 1;
  }
  return d;
}

/**
 * @param {Date | string} [from]
 * @param {number} [weekdays]
 * @returns {string} YYYY-MM-DD
 */
export function addBusinessDaysIso(from = new Date(), weekdays = 5) {
  return addBusinessDays(from, weekdays).toISOString().slice(0, 10);
}
