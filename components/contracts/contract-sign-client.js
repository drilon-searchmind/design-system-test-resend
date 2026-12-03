"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { BrandLogoMark } from "@/components/layout/brand-logo";
import { buildContractPaperHtml } from "@/lib/contracts/contract-document-paper";
import { cn } from "@/lib/utils";

/**
 * @param {{ token: string }} props
 */
export function ContractSignClient({ token }) {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(/** @type {string | null} */ (null));
  const [status, setStatus] = useState(
    /** @type {'pending' | 'unlocked' | 'signed' | 'expired' | 'invalid'} */ ("pending"),
  );
  const [clientName, setClientName] = useState("Kunden");
  const [contractLabel, setContractLabel] = useState("Aftale");
  const [signerEmail, setSignerEmail] = useState("");
  const [documentBodyMd, setDocumentBodyMd] = useState("");
  const [consentText, setConsentText] = useState("");
  const [cvr, setCvr] = useState("");
  const [startDateLabel, setStartDateLabel] = useState("");
  const [endDateLabel, setEndDateLabel] = useState("");
  /** @type {[Array<{ label: string; at?: string; detail?: string }>, Function]} */
  const [evidence, setEvidence] = useState(
    /** @type {Array<{ label: string; at?: string; detail?: string }>} */ ([]),
  );
  const [signature, setSignature] = useState(
    /** @type {null | { name?: string; email?: string; title?: string; company?: string; signedAt?: string; ip?: string; hash?: string }} */ (
      null
    ),
  );

  const [accessCode, setAccessCode] = useState("");
  const [signerName, setSignerName] = useState("");
  const [signerTitle, setSignerTitle] = useState("");
  const [signerCompany, setSignerCompany] = useState("");
  const [consentAccepted, setConsentAccepted] = useState(false);

  const openedAtRef = useRef(0);
  const maxScrollRef = useRef(0);
  const pageTrackedRef = useRef(false);

  const applyPayload = useCallback((data) => {
    const st = typeof data?.status === "string" ? data.status : "invalid";
    setStatus(
      st === "pending" || st === "unlocked" || st === "signed" || st === "expired" || st === "invalid"
        ? st
        : "invalid",
    );
    if (typeof data?.clientName === "string") setClientName(data.clientName);
    if (typeof data?.contractLabel === "string") setContractLabel(data.contractLabel);
    if (typeof data?.signerEmail === "string") setSignerEmail(data.signerEmail);
    if (typeof data?.signerNameHint === "string" && data.signerNameHint) {
      setSignerName((prev) => prev || data.signerNameHint);
    }
    if (typeof data?.documentBodyMd === "string") setDocumentBodyMd(data.documentBodyMd);
    if (typeof data?.consentText === "string") setConsentText(data.consentText);
    if (typeof data?.cvr === "string") setCvr(data.cvr);
    if (typeof data?.startDateLabel === "string") setStartDateLabel(data.startDateLabel);
    if (typeof data?.endDateLabel === "string") setEndDateLabel(data.endDateLabel);
    if (Array.isArray(data?.evidence)) setEvidence(data.evidence);
    if (data?.signature && typeof data.signature === "object") {
      setSignature(data.signature);
    }
    if (typeof data?.clientName === "string") {
      setSignerCompany((prev) => prev || data.clientName);
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/contracts/sign/${encodeURIComponent(token)}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok && data?.status !== "invalid") {
        throw new Error(typeof data?.error === "string" ? data.error : "Kunne ikke åbne linket");
      }
      applyPayload(data);
    } catch (err) {
      setStatus("invalid");
      setError(err instanceof Error ? err.message : "Fejl");
    } finally {
      setLoading(false);
    }
  }, [applyPayload, token]);

  useEffect(() => {
    queueMicrotask(() => {
      void load();
    });
  }, [load]);

  // GetAccept-style: log when the signing link is opened
  useEffect(() => {
    if (!token) return;
    openedAtRef.current = Date.now();
    void fetch(`/api/contracts/sign/${encodeURIComponent(token)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ intent: "track", kind: "opened" }),
    }).catch(() => {});
  }, [token]);

  // Engagement: scroll depth + dwell time as page_view
  useEffect(() => {
    if (status !== "unlocked" || !token) return;

    const onScroll = () => {
      const el = document.documentElement;
      const max = Math.max(1, el.scrollHeight - el.clientHeight);
      const pct = Math.round((el.scrollTop / max) * 100);
      if (pct > maxScrollRef.current) maxScrollRef.current = pct;
    };

    window.addEventListener("scroll", onScroll, { passive: true });

    const flush = () => {
      if (pageTrackedRef.current) return;
      pageTrackedRef.current = true;
      const durationMs = Date.now() - openedAtRef.current;
      void fetch(`/api/contracts/sign/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          intent: "track",
          kind: "page_view",
          page: 1,
          durationMs,
          scrollPct: maxScrollRef.current,
        }),
        keepalive: true,
      }).catch(() => {});
    };

    const t = window.setTimeout(() => {
      if (maxScrollRef.current >= 25 || Date.now() - openedAtRef.current > 8000) flush();
    }, 12000);

    window.addEventListener("pagehide", flush);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [status, token]);

  const unlock = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/contracts/sign/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ intent: "unlock", accessCode: accessCode.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(typeof data?.error === "string" ? data.error : "Forkert kode");
      applyPayload(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Fejl");
    } finally {
      setBusy(false);
    }
  }, [accessCode, applyPayload, token]);

  const sign = useCallback(async () => {
    if (!consentAccepted) {
      setError("Du skal acceptere erklæringen for at underskrive");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/contracts/sign/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          intent: "sign",
          signerName: signerName.trim(),
          signerTitle: signerTitle.trim() || undefined,
          signerCompany: signerCompany.trim() || undefined,
          consentAccepted: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(typeof data?.error === "string" ? data.error : "Kunne ikke underskrive");
      setStatus("signed");
      if (data?.signature) setSignature(data.signature);
      if (Array.isArray(data?.evidence)) setEvidence(data.evidence);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Fejl");
    } finally {
      setBusy(false);
    }
  }, [consentAccepted, signerCompany, signerName, signerTitle, token]);

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <p className="font-sans text-[14px] text-fg-muted">Indlæser…</p>
      </div>
    );
  }

  if (status === "invalid") {
    return (
      <Shell>
        <h1 className="font-sans text-[20px] font-semibold text-fg">Linket virker ikke</h1>
        <p className="mt-2 font-sans text-[14px] leading-relaxed text-fg-muted">
          Underskriftslinket er ugyldigt eller tilbagekaldt. Brug linket fra e-mailen, eller kontakt Searchmind.
        </p>
        {error ? <p className="mt-3 font-sans text-[12px] text-agency-bad">{error}</p> : null}
      </Shell>
    );
  }

  if (status === "expired") {
    return (
      <Shell>
        <h1 className="font-sans text-[20px] font-semibold text-fg">Linket er udløbet</h1>
        <p className="mt-2 font-sans text-[14px] leading-relaxed text-fg-muted">
          Bed Searchmind om at sende et nyt underskriftslink.
        </p>
      </Shell>
    );
  }

  if (status === "signed") {
    const paper = buildContractPaperHtml({
      title: contractLabel,
      clientName,
      bodyMd: documentBodyMd || "Aftalen er underskrevet.",
      cvr,
      startDateLabel,
      endDateLabel,
      evidence,
      signature:
        signature ??
        ({
          name: signerName,
          email: signerEmail,
          title: signerTitle,
          company: signerCompany,
          signedAt: new Date().toISOString(),
        }),
    });
    return (
      <Shell wide>
        <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-soft">
          Elektronisk underskrift
        </p>
        <h1 className="mt-1 font-sans text-[20px] font-semibold text-fg">Aftalen er underskrevet</h1>
        <p className="mt-2 font-sans text-[14px] leading-relaxed text-fg-muted">
          Tak. Din elektroniske underskrift er registreret for <strong>{contractLabel}</strong> ({clientName}).
          Searchmind har modtaget bekræftelsen — du kan gemme dokumentet nedenfor.
        </p>
        <PaperFrame html={paper.bodyHtml} />
        <button
          type="button"
          onClick={() => window.print()}
          className="mt-4 w-full rounded-lg border border-border bg-canvas px-4 py-2.5 font-sans text-[13px] font-semibold text-fg transition hover:bg-surface-muted"
        >
          Gem som PDF
        </button>
      </Shell>
    );
  }

  if (status === "pending") {
    return (
      <Shell>
        <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-soft">Searchmind</p>
        <h1 className="mt-1 font-sans text-[20px] font-semibold text-fg">Bekræft adgang</h1>
        <p className="mt-2 font-sans text-[14px] leading-relaxed text-fg-muted">
          Du er ved at åbne <strong>{contractLabel}</strong> for {clientName}. Indtast adgangskoden fra e-mailen.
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
          disabled={busy || accessCode.length !== 6}
          onClick={() => void unlock()}
          className={cn(
            "mt-5 w-full rounded-lg border border-agency-brand-border bg-agency-brand-soft px-4 py-2.5 font-sans text-[13px] font-semibold text-agency-brand transition hover:bg-agency-brand-soft/80",
            (busy || accessCode.length !== 6) && "opacity-50",
          )}
        >
          {busy ? "Tjekker…" : "Fortsæt"}
        </button>
      </Shell>
    );
  }

  const paper = buildContractPaperHtml({
    title: contractLabel,
    clientName,
    bodyMd: documentBodyMd || "Ingen kontrakttekst.",
    cvr,
    startDateLabel,
    endDateLabel,
    evidence,
    signature: null,
  });

  return (
    <Shell wide>
      <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-soft">
        Elektronisk underskrift
      </p>
      <h1 className="mt-1 font-sans text-[20px] font-semibold text-fg">{contractLabel}</h1>
      <p className="mt-1 font-sans text-[13px] text-fg-muted">
        {clientName}
        {signerEmail ? ` · ${signerEmail}` : ""}
      </p>

      <PaperFrame html={paper.bodyHtml} />

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <Field label="Fulde navn *">
          <input
            value={signerName}
            onChange={(e) => setSignerName(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-border bg-canvas px-3 py-2.5 font-sans text-[13px] text-fg outline-none focus:border-fg/40"
            required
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
          {consentText ||
            "Jeg bekræfter, at jeg er berettiget til at indgå aftalen, og at min elektroniske underskrift er bindende."}
        </span>
      </label>

      <p className="mt-3 font-sans text-[11px] leading-relaxed text-fg-quiet">
        Ved underskrift registreres navn, e-mail, tidspunkt, IP-adresse og en hash af dokumentet som bevis
        (simpel elektronisk underskrift / eIDAS SES).
      </p>

      {error ? <p className="mt-3 font-sans text-[12px] text-agency-bad">{error}</p> : null}

      <button
        type="button"
        disabled={busy || !consentAccepted || signerName.trim().length < 2}
        onClick={() => void sign()}
        className={cn(
          "mt-5 w-full rounded-lg border border-agency-brand-border bg-agency-brand-soft px-4 py-2.5 font-sans text-[13px] font-semibold text-agency-brand transition hover:bg-agency-brand-soft/80",
          (busy || !consentAccepted || signerName.trim().length < 2) && "opacity-50",
        )}
      >
        {busy ? "Underskriver…" : "Underskriv aftalen"}
      </button>
    </Shell>
  );
}

/**
 * @param {{ html: string }} props
 */
function PaperFrame({ html }) {
  return (
    <div className="contract-paper-frame mt-6 overflow-hidden rounded-sm border border-border bg-[#eceae4] shadow-[0_16px_48px_rgba(0,0,0,0.1)]">
      <div className="flex items-center justify-between border-b border-black/10 bg-white/75 px-4 py-2">
        <span className="font-sans text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-soft">
          Kontraktdokument
        </span>
        <span className="font-sans text-[10px] tabular-nums text-fg-quiet">PDF-visning · A4</span>
      </div>
      <div className="max-h-[min(62vh,720px)] overflow-y-auto px-3 py-6 sm:px-8">
        <article
          className="contract-paper mx-auto min-h-[70vh] max-w-[42rem] bg-white px-8 py-10 shadow-sm ring-1 ring-black/5 sm:px-12 sm:py-12"
          // Trusted HTML from our own markdown → HTML pipeline
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </div>
      <style>{`
        .contract-paper .paper-brandbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding-bottom: 14px;
          border-bottom: 1px solid #e5e7eb;
          margin-bottom: 1.5rem;
        }
        .contract-paper .paper-brand {
          font-weight: 600;
          font-size: 13px;
          letter-spacing: -0.01em;
          color: #171b22;
        }
        .contract-paper .paper-brand small {
          display: block;
          font-weight: 500;
          font-size: 9.5px;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: #82868e;
          line-height: 1.2;
        }
        .contract-paper .paper-eyebrow {
          font-size: 10.5px;
          font-weight: 600;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: #4a5ce0;
          margin: 0 0 8px;
        }
        .contract-paper .paper-title {
          font-size: 1.65rem;
          line-height: 1.15;
          letter-spacing: -0.02em;
          font-weight: 600;
          margin: 0 0 1rem;
          color: #171b22;
        }
        .contract-paper .paper-meta {
          display: flex;
          flex-wrap: wrap;
          gap: 8px 28px;
          background: #f3f5f8;
          border: 1px solid #e5e7eb;
          border-radius: 10px;
          padding: 12px 16px;
          margin-bottom: 1.25rem;
        }
        .contract-paper .paper-meta dt {
          font-size: 9.5px;
          font-weight: 600;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: #82868e;
        }
        .contract-paper .paper-meta dd {
          margin: 2px 0 0;
          font-weight: 600;
          font-size: 13px;
          color: #171b22;
        }
        .contract-paper .paper-body {
          font-size: 13.5px;
          line-height: 1.65;
          color: #1a1d24;
        }
        .contract-paper .paper-body h2,
        .contract-paper .paper-body h3,
        .contract-paper .paper-evidence h2 {
          margin: 1.4rem 0 0.4rem;
          font-weight: 600;
          letter-spacing: -0.01em;
          color: #171b22;
        }
        .contract-paper .paper-body h2,
        .contract-paper .paper-evidence h2 {
          font-size: 15px;
          padding-top: 1rem;
          border-top: 1px solid #e5e7eb;
        }
        .contract-paper .paper-body h3 {
          font-size: 13.5px;
        }
        .contract-paper .paper-body p {
          margin: 0 0 0.65rem;
        }
        .contract-paper .paper-body ul {
          list-style: none;
          padding: 0;
          margin: 0 0 0.75rem;
        }
        .contract-paper .paper-body li {
          position: relative;
          padding-left: 1.1rem;
          margin: 0.2rem 0;
        }
        .contract-paper .paper-body li::before {
          content: "";
          position: absolute;
          left: 0.25rem;
          top: 0.62em;
          width: 5px;
          height: 5px;
          border-radius: 50%;
          background: #4a5ce0;
        }
        .contract-paper .paper-chip {
          display: inline-block;
          font-size: 10.5px;
          font-weight: 600;
          line-height: 1;
          padding: 5px 9px;
          border-radius: 999px;
          border: 1px solid transparent;
        }
        .contract-paper .paper-chip-ok {
          background: #dcf2e3;
          color: #0e9254;
          border-color: #b7e4c7;
        }
        .contract-paper .paper-chip-warn {
          background: #ffefd5;
          color: #9a6a00;
          border-color: #f5d9a6;
        }
        .contract-paper .paper-sig,
        .contract-paper .paper-evidence {
          margin-top: 2rem;
          background: #f3f5f8;
          border: 1px solid #e5e7eb;
          border-radius: 12px;
          padding: 1.1rem 1.2rem;
        }
        .contract-paper .paper-sig-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 0.65rem;
        }
        .contract-paper .paper-sig h3 {
          margin: 0;
          font-size: 14px;
          font-weight: 600;
        }
        .contract-paper .paper-sig dl {
          margin: 0;
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 12px 24px;
        }
        .contract-paper .paper-sig dt {
          font-size: 9.5px;
          font-weight: 600;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: #82868e;
        }
        .contract-paper .paper-sig dd {
          margin: 2px 0 0;
          font-weight: 500;
          overflow-wrap: anywhere;
        }
        .contract-paper .paper-mono {
          font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
          font-size: 10px;
          word-break: break-all;
        }
        .contract-paper .paper-muted {
          color: #595e66;
          font-size: 11px;
          margin: 0.75rem 0 0;
        }
        .contract-paper .paper-evidence ol {
          margin: 0;
          padding: 0;
          list-style: none;
        }
        .contract-paper .paper-evidence li {
          display: flex;
          flex-direction: column;
          gap: 2px;
          padding: 0.55rem 0;
          border-top: 1px solid #e5e7eb;
          font-size: 12.5px;
        }
        .contract-paper .paper-evidence li:first-child {
          border-top: 0;
        }
        .contract-paper .paper-evidence li span {
          color: #595e66;
          font-size: 12px;
        }
        @media (max-width: 640px) {
          .contract-paper .paper-sig dl {
            grid-template-columns: 1fr;
          }
        }
        @media print {
          .contract-paper-frame {
            border: 0 !important;
            box-shadow: none !important;
            background: #fff !important;
          }
          .contract-paper-frame > div:first-child,
          .contract-paper-frame ~ button {
            display: none !important;
          }
          .contract-paper-frame > div:nth-child(2) {
            max-height: none !important;
            overflow: visible !important;
            padding: 0 !important;
          }
        }
      `}</style>
    </div>
  );
}

/**
 * @param {{ children: import('react').ReactNode; wide?: boolean }} props
 */
function Shell({ children, wide = false }) {
  return (
    <div
      className={cn(
        "mx-auto w-full rounded-2xl border border-border bg-canvas p-6 shadow-sm md:p-8",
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
