/**
 * Shared “paper” document rendering for the signing UI (GetAccept-style PDF look).
 * Server-safe: returns HTML fragment + CSS class names used by the client shell.
 */

import { markdownToHtml } from "@/lib/contracts/contract-document-html";

/** @param {unknown} v */
function fmtDateTime(v) {
  if (!v) return "";
  const d = v instanceof Date ? v : new Date(String(v));
  if (Number.isNaN(d.getTime())) return String(v);
  return d.toLocaleString("da-DK", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Europe/Copenhagen",
  });
}

/**
 * @param {{
 *   title: string;
 *   clientName?: string;
 *   bodyMd: string;
 *   cvr?: string;
 *   startDateLabel?: string;
 *   endDateLabel?: string;
 *   evidence?: Array<{ label: string; at?: string | Date | null; detail?: string }>;
 *   signature?: {
 *     name?: string; email?: string; title?: string; company?: string; signedAt?: unknown;
 *     ip?: string; hash?: string;
 *   } | null;
 * }} input
 */
export function buildContractPaperHtml(input) {
  const sig = input.signature;
  const signed = Boolean(sig && (sig.name || sig.signedAt));

  /** @type {string[]} */
  const metaBits = [];
  if (input.clientName) {
    metaBits.push(
      `<div><dt>Kunde</dt><dd>${escapeHtml(input.clientName)}</dd></div>`,
    );
  }
  if (input.cvr) {
    metaBits.push(`<div><dt>CVR</dt><dd>${escapeHtml(input.cvr)}</dd></div>`);
  }
  if (input.startDateLabel) {
    metaBits.push(
      `<div><dt>Startdato</dt><dd>${escapeHtml(input.startDateLabel)}</dd></div>`,
    );
  }
  if (input.endDateLabel) {
    metaBits.push(
      `<div><dt>Slutdato</dt><dd>${escapeHtml(input.endDateLabel)}</dd></div>`,
    );
  }
  if (signed && sig?.signedAt) {
    metaBits.push(
      `<div><dt>Underskrevet</dt><dd>${escapeHtml(fmtDateTime(sig.signedAt))}</dd></div>`,
    );
  }

  const sigRows =
    signed && sig ?
      [
        ["Underskrevet af", String(sig.name ?? "")],
        ["Titel", String(sig.title ?? "")],
        ["Virksomhed", String(sig.company ?? "")],
        ["E-mail", String(sig.email ?? "")],
        ["Tidspunkt", fmtDateTime(sig.signedAt)],
        ["IP-adresse", String(sig.ip ?? "")],
        ["Dokument-hash (SHA-256)", String(sig.hash ?? ""), true],
      ]
    : [];

  const sigBlock =
    signed ?
      `<section class="paper-sig">
  <div class="paper-sig-head"><h3>Underskrift</h3><span class="paper-chip paper-chip-ok">Underskrevet</span></div>
  <dl>${sigRows
    .filter(([, v]) => v)
    .map(
      ([k, v, mono]) =>
        `<div><dt>${escapeHtml(k)}</dt><dd${mono ? ' class="paper-mono"' : ""}>${escapeHtml(v)}</dd></div>`,
    )
    .join("")}</dl>
  <p class="paper-muted">Simpel elektronisk underskrift (eIDAS SES).</p>
</section>`
    : `<section class="paper-sig">
  <div class="paper-sig-head"><h3>Underskrift</h3><span class="paper-chip paper-chip-warn">Afventer underskrift</span></div>
  <p class="paper-muted">Dokumentet er endnu ikke underskrevet.</p>
</section>`;

  const evidence = Array.isArray(input.evidence) ? input.evidence.filter((e) => e?.label) : [];
  const evidenceBlock =
    evidence.length ?
      `<section class="paper-evidence">
  <h2>Bevis og tidslinje</h2>
  <p class="paper-muted" style="margin-bottom:12px">Tidsstempler for denne aftale (Europe/Copenhagen).</p>
  <ol>${evidence
    .map((e) => {
      const at = e.at ? fmtDateTime(e.at) : "—";
      const detail = e.detail ? ` — ${escapeHtml(e.detail)}` : "";
      return `<li><strong>${escapeHtml(e.label)}</strong><span>${escapeHtml(at)}${detail}</span></li>`;
    })
    .join("")}</ol>
</section>`
    : "";

  return {
    title: input.title,
    signed,
    bodyHtml: `
<header class="paper-brandbar">
  <div class="paper-brand"><span>Searchmind<small>1337 OS</small></span></div>
  <span class="paper-chip ${signed ? "paper-chip-ok" : "paper-chip-warn"}">${signed ? "Underskrevet" : "Afventer underskrift"}</span>
</header>
<p class="paper-eyebrow">Aftale</p>
<h1 class="paper-title">${escapeHtml(input.title)}</h1>
${metaBits.length ? `<dl class="paper-meta">${metaBits.join("")}</dl>` : ""}
<div class="paper-body">${markdownToHtml(input.bodyMd)}</div>
${sigBlock}
${evidenceBlock}
`,
  };
}

/** @param {unknown} s */
function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
