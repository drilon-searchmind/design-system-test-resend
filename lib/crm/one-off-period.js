import { isMonthKey, monthKey } from "@/lib/crm/upsell-utils";
import { isCurrentReportPeriod } from "@/lib/crm/report-period";

/**
 * Engangs (web) er månedsmærket: vises kun i den måned beløbet hører til,
 * og nulstilles i DB når den aktuelle rapportmåned ruller videre.
 */

/**
 * @param {{
 *   oneOffWebAmount?: number | null;
 *   oneOffWebMonth?: string | null;
 * }} client
 * @param {string} ym "YYYY-MM"
 * @returns {{ amount: number; month: string | null; applies: boolean }}
 */
export function resolveOneOffForMonth(client, ym) {
  const amount =
    typeof client.oneOffWebAmount === "number" && Number.isFinite(client.oneOffWebAmount) ?
      Math.max(0, client.oneOffWebAmount)
    : 0;
  const month =
    typeof client.oneOffWebMonth === "string" && isMonthKey(client.oneOffWebMonth) ?
      client.oneOffWebMonth
    : null;

  // Legacy uden månedsmærke: kun synlig i indeværende rapportmåned
  if (!month) {
    const [y, m] = ym.split("-").map(Number);
    const applies = amount > 0 && isCurrentReportPeriod(y, m);
    return { amount: applies ? amount : 0, month: null, applies };
  }

  const applies = amount > 0 && month === ym;
  return { amount: applies ? amount : 0, month, applies };
}

/**
 * Når engangs opdateres: behold akkumulering inden for samme måned, ellers start forfra.
 * @param {number | null | undefined} previousAmount
 * @param {string | null | undefined} previousMonth
 * @param {number} addOrSet
 * @param {string} ym
 * @param {'add' | 'set'} mode
 */
export function nextOneOffState(previousAmount, previousMonth, addOrSet, ym, mode = "add") {
  const prev =
    typeof previousAmount === "number" && Number.isFinite(previousAmount) ? previousAmount : 0;
  const sameMonth = previousMonth === ym;
  if (mode === "set") {
    return { oneOffWebAmount: Math.max(0, addOrSet), oneOffWebMonth: ym };
  }
  if (!sameMonth) {
    return { oneOffWebAmount: Math.max(0, addOrSet), oneOffWebMonth: ym };
  }
  return { oneOffWebAmount: Math.max(0, prev + addOrSet), oneOffWebMonth: ym };
}

/**
 * Skal lagret engangs ryddes fordi den aktuelle måned er rykket videre?
 * @param {{ oneOffWebAmount?: number | null; oneOffWebMonth?: string | null }} client
 * @param {{ year: number; month: number }} period
 */
export function shouldExpireOneOff(client, period) {
  if (!isCurrentReportPeriod(period.year, period.month)) return false;
  const amount =
    typeof client.oneOffWebAmount === "number" && client.oneOffWebAmount > 0 ?
      client.oneOffWebAmount
    : 0;
  if (amount <= 0) return false;
  const currentYm = monthKey(period.year, period.month);
  const tagged =
    typeof client.oneOffWebMonth === "string" && isMonthKey(client.oneOffWebMonth) ?
      client.oneOffWebMonth
    : null;
  // Tagged til tidligere måned → expire. Untagged legacy på current view: keep until tagged/cleared.
  return tagged != null && tagged < currentYm;
}
