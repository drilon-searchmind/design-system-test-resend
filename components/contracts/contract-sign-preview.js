"use client";

import { useEffect, useMemo, useState } from "react";

import { ContractPaperFrame } from "@/components/contracts/contract-paper-frame";
import { BrandLogoMark } from "@/components/layout/brand-logo";
import { CONTRACT_PREVIEW_ACCESS_CODE } from "@/lib/contracts/preview-signing";
import { buildContractPaperHtml } from "@/lib/contracts/contract-document-paper";
import { CONTRACT_SIGNING_CONSENT_TEXT } from "@/lib/contracts/signing-token";
import { cn } from "@/lib/utils";

/**
 * Lokal simulering af kundens underskriftsflow (til Send kontrakt → Live preview).
 * Kræver ingen API — koden {@link CONTRACT_PREVIEW_ACCESS_CODE} låser altid op.
 *
 * @param {{
 *   clientName: string;
 *   contractLabel: string;
 *   documentBodyMd: string;
 *   signerName?: string;
 *   signerEmail?: string;
 *   signerTitle?: string;
 *   cvr?: string;
 *   resetKey?: string | number;
 * }} props
 */
export function ContractSignPreview({
  clientName,
  contractLabel,
  documentBodyMd,
  signerName: signerNameHint = "",
  signerEmail = "",
  signerTitle: signerTitleHint = "",
  cvr = "",
  resetKey = "0",
}) {
  const [status, setStatus] = useState(
    /** @type {'pending' | 'unlocked' | 'signed'} */ ("pending"),
  );
  const [accessCode, setAccessCode] = useState("");
  const [error, setError] = useState(/** @type {string | null} */ (null));
  const [signerName, setSignerName] = useState(signerNameHint);
  const [signerTitle, setSignerTitle] = useState(signerTitleHint);
  const [signerCompany, setSignerCompany] = useState(clientName);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [signedAt, setSignedAt] = useState(/** @type {string | null} */ (null));

  useEffect(() => {
    setStatus("pending");
    setAccessCode("");
    setError(null);
    setSignerName(signerNameHint);
    setSignerTitle(signerTitleHint);
    setSignerCompany(clientName);
    setConsentAccepted(false);
    setSignedAt(null);
  }, [resetKey, clientName, signerNameHint, signerTitleHint]);

  const evidence = useMemo(() => {
    const opened = new Date();
    const unlocked = new Date(opened.getTime() + 45_000);
    const signed = signedAt ? new Date(signedAt) : null;
    /** @type {Array<{ label: string; at?: string; detail?: string }>} */
    const rows = [
      {
        label: "Invitation sendt",
        at: new Date(opened.getTime() - 3_600_000).toISOString(),
        detail: signerEmail || undefined,
      },
      {
        label: "Link åbnet",
        at: opened.toISOString(),
        detail: "Preview (simuleret)",
      },
    ];
    if (status === "unlocked" || status === "signed") {
      rows.push({
        label: "Dokument låst op",
        at: unlocked.toISOString(),
        detail: "Adgangskode bekræftet",
      });
    }
    if (status === "signed" && signed) {
      rows.push({
        label: "Underskrevet",
        at: signed.toISOString(),
        detail: signerName || undefined,
      });
    }
    return rows;
  }, [signerEmail, signerName, signedAt, status]);

  const signature =
    status === "signed" ?
      {
        name: signerName,
        email: signerEmail,
        title: signerTitle,
        company: signerCompany,
        signedAt: signedAt ?? new Date().toISOString(),
        ip: "203.0.113.10",
        hash: "preview…" + CONTRACT_PREVIEW_ACCESS_CODE,
      }
    : null;

  function unlock() {
    setError(null);
    if (accessCode.trim() !== CONTRACT_PREVIEW_ACCESS_CODE) {
      setError(`Forkert kode. Brug prøvekoden ${CONTRACT_PREVIEW_ACCESS_CODE}.`);
      return;
    }
    setStatus("unlocked");
  }

  function sign() {
    if (!consentAccepted) {
      setError("Du skal acceptere erklæringen for at underskrive");
      return;
    }
    if (signerName.trim().length < 2) {
      setError("Angiv fulde navn");
      return;
    }
    setError(null);
    setSignedAt(new Date().toISOString());
    setStatus("signed");
  }

  if (status === "pending") {
    return (
      <Shell>
        <p className="rounded-lg border border-agency-brand-border/50 bg-agency-brand-soft/40 px-3 py-2 font-sans text-[11px] leading-snug text-agency-brand">
          Live preview — prøvekode <span className="font-mono font-semibold tracking-widest">{CONTRACT_PREVIEW_ACCESS_CODE}</span>
        </p>
        <p className="mt-4 text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-soft">Searchmind</p>
        <h1 className="mt-1 font-sans text-[20px] font-semibold text-fg">Bekræft adgang</h1>
        <p className="mt-2 font-sans text-[14px] leading-relaxed text-fg-muted">
          Du er ved at åbne <strong>{contractLabel}</strong> for {clientName}. Indtast adgangskoden fra
          e-mailen.
        </p>
        <label className="mt-5 block font-sans text-[12px] font-medium text-fg-muted">
          Adgangskode (6 cifre)
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={accessCode}
            onChange={(e) => setAccessCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            className="mt-1.5 w-full rounded-xl border border-border bg-canvas px-3 py-2.5 font-mono text-[18px] tracking-[0.35em] text-fg outline-none focus:border-fg/40"
            placeholder="••••••"
          />
        </label>
        {error ? <p className="mt-3 font-sans text-[12px] text-agency-bad">{error}</p> : null}
        <button
          type="button"
          disabled={accessCode.length !== 6}
          onClick={unlock}
          className={cn(
            "mt-5 w-full rounded-lg border border-agency-brand-border bg-agency-brand-soft px-4 py-2.5 font-sans text-[13px] font-semibold text-agency-brand transition hover:bg-agency-brand-soft/80",
            accessCode.length !== 6 && "opacity-50",
          )}
        >
          Fortsæt
        </button>
        <button
          type="button"
          onClick={() => {
            setAccessCode(CONTRACT_PREVIEW_ACCESS_CODE);
            setError(null);
          }}
          className="mt-2 w-full rounded-lg px-4 py-2 font-sans text-[12px] font-medium text-fg-muted transition hover:text-fg"
        >
          Udfyld prøvekode
        </button>
      </Shell>
    );
  }

  const paper = buildContractPaperHtml({
    title: contractLabel,
    clientName,
    bodyMd: documentBodyMd || "Ingen kontrakttekst.",
    cvr,
    evidence,
    signature,
  });

  if (status === "signed") {
    return (
      <Shell wide>
        <p className="rounded-lg border border-agency-ok-border/40 bg-agency-ok-soft/35 px-3 py-2 font-sans text-[11px] leading-snug text-agency-ok">
          Preview · aftalen er underskrevet (simuleret)
        </p>
        <p className="mt-4 text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-soft">
          Elektronisk underskrift
        </p>
        <h1 className="mt-1 font-sans text-[20px] font-semibold text-fg">Aftalen er underskrevet</h1>
        <p className="mt-2 font-sans text-[14px] leading-relaxed text-fg-muted">
          Tak. Din elektroniske underskrift er registreret for <strong>{contractLabel}</strong> (
          {clientName}). Searchmind har modtaget bekræftelsen — du kan gemme dokumentet nedenfor.
        </p>
        <ContractPaperFrame html={paper.bodyHtml} maxHeightClass="max-h-[min(52vh,640px)]" />
        <button
          type="button"
          onClick={() => {
            setStatus("pending");
            setAccessCode("");
            setConsentAccepted(false);
            setSignedAt(null);
            setError(null);
          }}
          className="mt-4 w-full rounded-lg border border-border bg-canvas px-4 py-2.5 font-sans text-[13px] font-semibold text-fg transition hover:bg-surface-muted"
        >
          Start forfra i preview
        </button>
      </Shell>
    );
  }

  return (
    <Shell wide>
      <p className="rounded-lg border border-agency-brand-border/50 bg-agency-brand-soft/40 px-3 py-2 font-sans text-[11px] leading-snug text-agency-brand">
        Live preview · dokument åbnet
      </p>
      <p className="mt-4 text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-soft">
        Elektronisk underskrift
      </p>
      <h1 className="mt-1 font-sans text-[20px] font-semibold text-fg">{contractLabel}</h1>
      <p className="mt-1 font-sans text-[13px] text-fg-muted">
        {clientName}
        {signerEmail ? ` · ${signerEmail}` : ""}
      </p>

      <ContractPaperFrame html={paper.bodyHtml} maxHeightClass="max-h-[min(52vh,640px)]" />

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <Field label="Fulde navn *">
          <input
            value={signerName}
            onChange={(e) => setSignerName(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-border bg-canvas px-3 py-2.5 font-sans text-[13px] text-fg outline-none focus:border-fg/40"
          />
        </Field>
        <Field label="Titel / rolle">
          <input
            value={signerTitle}
            onChange={(e) => setSignerTitle(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-border bg-canvas px-3 py-2.5 font-sans text-[13px] text-fg outline-none focus:border-fg/40"
          />
        </Field>
        <Field label="Virksomhed">
          <input
            value={signerCompany}
            onChange={(e) => setSignerCompany(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-border bg-canvas px-3 py-2.5 font-sans text-[13px] text-fg outline-none focus:border-fg/40"
          />
        </Field>
        <Field label="E-mail">
          <input
            value={signerEmail}
            readOnly
            className="mt-1.5 w-full rounded-xl border border-border bg-canvas px-3 py-2.5 font-sans text-[13px] text-fg opacity-70 outline-none"
          />
        </Field>
      </div>

      <label className="mt-5 flex items-start gap-3 rounded-xl border border-border bg-canvas p-3">
        <input
          type="checkbox"
          checked={consentAccepted}
          onChange={(e) => setConsentAccepted(e.target.checked)}
          className="mt-1"
        />
        <span className="font-sans text-[12px] leading-relaxed text-fg-muted">
          {CONTRACT_SIGNING_CONSENT_TEXT}
        </span>
      </label>

      <p className="mt-3 font-sans text-[11px] leading-relaxed text-fg-quiet">
        Ved underskrift registreres navn, e-mail, tidspunkt, IP-adresse og en hash af dokumentet som bevis
        (simuleret i preview).
      </p>

      {error ? <p className="mt-3 font-sans text-[12px] text-agency-bad">{error}</p> : null}

      <button
        type="button"
        disabled={!consentAccepted || signerName.trim().length < 2}
        onClick={sign}
        className={cn(
          "mt-5 w-full rounded-lg border border-agency-brand-border bg-agency-brand-soft px-4 py-2.5 font-sans text-[13px] font-semibold text-agency-brand transition hover:bg-agency-brand-soft/80",
          (!consentAccepted || signerName.trim().length < 2) && "opacity-50",
        )}
      >
        Underskriv aftalen
      </button>
    </Shell>
  );
}

/**
 * @param {{ children: import('react').ReactNode; wide?: boolean }} props
 */
function Shell({ children, wide = false }) {
  return (
    <div
      className={cn(
        "mx-auto w-full rounded-2xl border border-border bg-canvas p-5 shadow-sm md:p-6",
        wide ? "max-w-3xl" : "max-w-lg",
      )}
    >
      <BrandLogoMark />
      {children}
    </div>
  );
}

/**
 * @param {{ label: string; children: import('react').ReactNode }} props
 */
function Field({ label, children }) {
  return (
    <label className="block font-sans text-[12px] font-medium text-fg-muted">
      {label}
      {children}
    </label>
  );
}
