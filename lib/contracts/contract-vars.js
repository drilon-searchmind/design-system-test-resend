/** Template variables + agreement-details block shared by the send flow. */

import { isRecurringContractType, serviceLineUnitDa } from "@/lib/contracts/contract-services";

/** Tokens that put commercial terms into a contract document. */
const TERMS_TOKENS = ["{{monthlyValue}}", "{{services}}", "{{servicesList}}", "{{priceTable}}"];

export const STANDARD_TERMS_MD = `## Standardvilkår

1. **Fakturering.** Løbende ydelser faktureres månedligt forud, medmindre andet er aftalt. Engangsydelser faktureres som egne fakturalinjer ved opstart/levering.
2. **Opsigelse.** Aftalen kan opsiges med det varselsantal dage, der fremgår af aftalen, til udgangen af en kalendermåned, medmindre en slutdato er aftalt.
3. **Fortrolighed og GDPR.** Dokumentet må ikke videregives til 3. part. Parterne behandler fortrolige oplysninger fortroligt og i overensstemmelse med gældende lovgivning, herunder Searchminds databehandleraftale.
4. **Elektronisk underskrift.** Parterne anerkender, at elektronisk underskrift (eIDAS SES) er bindende. Signaturcertifikat og dokument-fingeraftryk fremgår af aftalen.
5. **Scope.** Arbejde uden for aftalens scope aftales og godkendes skriftligt, inden det påbegyndes.
6. **Dansk ret.** Aftalen er underlagt dansk ret.`;

/**
 * @param {string | Date | undefined | null} d
 */
function formatDateDa(d) {
  if (!d) return "";
  const date = d instanceof Date ? d : new Date(String(d));
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("da-DK", { day: "numeric", month: "long", year: "numeric" });
}

/**
 * @param {number | undefined} value
 * @param {string} currency
 */
export function formatContractMoney(value, currency = "DKK") {
  if (typeof value !== "number" || !Number.isFinite(value)) return "";
  return `${value.toLocaleString("da-DK", { maximumFractionDigits: 2 })} ${currency}`;
}

/**
 * @param {{
 *   clientName: string;
 *   signerName: string;
 *   contractLabel: string;
 *   noticeDays: number | string;
 *   paymentTerms?: string;
 *   cvr?: string;
 *   value?: number;
 *   currency?: string;
 *   serviceLabels?: string[];
 *   serviceLines?: Array<{ key: string; name: string; amount: number; billing?: string; departmentKey?: string }>;
 *   type?: string;
 *   startDate?: Date | string;
 *   renewalDate?: Date | string;
 *   endDate?: Date | string;
 *   customTermsMd?: string;
 * }} input
 * @returns {Record<string, string>}
 */
export function buildContractVars(input) {
  const currency = input.currency ?? "DKK";
  const lines = (input.serviceLines ?? []).filter((l) => l && l.name);
  const recurring = isRecurringContractType(input.type);
  const monthly = lines.filter((l) => (l.billing ?? "monthly") === "monthly");
  const oneOff = lines.filter((l) => l.billing === "one_off");
  const annual = lines.filter((l) => l.billing === "annual");
  const lineText = (l) =>
    l.amount > 0 ?
      `${l.name} (${formatContractMoney(l.amount, currency)} ${serviceLineUnitDa(l, input.type)})`
    : l.name;
  const section = (title, rows) =>
    rows.length ? `### ${title}\n${rows.map((l) => `- ${lineText(l)}`).join("\n")}` : "";
  const priceTable = [section("Løbende (pr. md)", monthly), section("Engangs (egne fakturalinjer)", oneOff), section("Årlige", annual)]
    .filter(Boolean)
    .join("\n\n");
  return {
    clientName: input.clientName,
    signerName: input.signerName,
    contractLabel: input.contractLabel,
    noticeDays: String(input.noticeDays),
    paymentTerms: String(input.paymentTerms ?? "").trim(),
    today: new Date().toISOString().slice(0, 10),
    clientCvr: input.cvr ?? "",
    monthlyValue: formatContractMoney(input.value, input.currency ?? "DKK"),
    services: lines.length ? lines.map(lineText).join(", ") : (input.serviceLabels ?? []).join(", "),
    servicesList: lines.length ? lines.map((l) => `- ${lineText(l)}`).join("\n") : "",
    priceTable: priceTable || (lines.length ? lines.map((l) => `- ${lineText(l)}`).join("\n") : ""),
    valueLabel: recurring ? "Månedligt vederlag (MRR)" : "Samlet engangsbeløb",
    startDate: formatDateDa(input.startDate),
    renewalDate: formatDateDa(input.renewalDate),
    endDate: formatDateDa(input.endDate),
    customTerms: String(input.customTermsMd ?? "").trim(),
  };
}

/**
 * Templates written before the commercial tokens existed would drop the price and the
 * service lines from the signed document. When a template does not reference them,
 * append an "Aftaledetaljer" block so the customer always sees what they sign.
 * @param {string} source raw template/document text (before rendering)
 * @param {Record<string, string>} vars
 */
export function withAgreementDetails(source, vars) {
  let out = String(source ?? "");
  const hasCommercial = TERMS_TOKENS.some((t) => out.includes(t));

  if (!hasCommercial) {
    /** @type {string[]} */
    const lines = [];
    if (vars.priceTable) lines.push(`**Pristabel:**\n\n${vars.priceTable}\n`);
    else if (vars.servicesList) lines.push(`**Ydelser:**\n\n${vars.servicesList}\n`);
    else if (vars.services) lines.push(`**Ydelser:** ${vars.services}  `);
    if (vars.monthlyValue) {
      lines.push(`**${vars.valueLabel ?? "Månedligt vederlag (MRR)"}:** ${vars.monthlyValue}  `);
    }
    if (vars.paymentTerms) lines.push(`**Betalingsbetingelser:** ${vars.paymentTerms}  `);
    if (vars.startDate) lines.push(`**Startdato:** ${vars.startDate}  `);
    if (vars.endDate) lines.push(`**Slutdato:** ${vars.endDate}  `);
    if (vars.renewalDate) lines.push(`**Fornyelse:** ${vars.renewalDate}  `);
    if (lines.length) {
      out = `${out.trimEnd()}\n\n## Aftaledetaljer\n${lines.join("\n")}\n`;
    }
  }

  if (vars.customTerms && !out.includes(vars.customTerms)) {
    out = `${out.trimEnd()}\n\n## Øvrige oplysninger\n${vars.customTerms}\n`;
  }

  if (!/##\s*Standardvilkår/i.test(out)) {
    out = `${out.trimEnd()}\n\n${STANDARD_TERMS_MD}\n`;
  }

  return out;
}
