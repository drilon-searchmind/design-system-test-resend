/** Standardvalg for betalingsbetingelser på ny kontrakt. */

export const DEFAULT_PAYMENT_TERMS = "Netto 14 dage";

/** @type {Array<{ value: string; label: string }>} */
export const PAYMENT_TERMS_OPTIONS = [
  { value: "Netto 8 dage", label: "Netto 8 dage" },
  { value: "Netto 14 dage", label: "Netto 14 dage" },
  { value: "Netto 30 dage", label: "Netto 30 dage" },
  { value: "Netto 45 dage", label: "Netto 45 dage" },
  { value: "Forudbetaling", label: "Forudbetaling" },
  { value: "Efter aftale", label: "Efter aftale" },
];

/** @param {unknown} raw */
export function normalizePaymentTerms(raw) {
  const s = typeof raw === "string" ? raw.trim() : "";
  return s || DEFAULT_PAYMENT_TERMS;
}
