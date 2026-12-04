import mongoose from "mongoose";

import { DEFAULT_PAYMENT_TERMS } from "@/lib/contracts/payment-terms";
import { buildContractVars, withAgreementDetails } from "@/lib/contracts/contract-vars";
import {
  hasUnresolvedContractTokens,
  renderContractTemplateText,
} from "@/lib/email/contract-template-render";
import Client from "@/lib/db/models/client";
import Contract from "@/lib/db/models/contract";
import { connectDb } from "@/lib/db/mongoose";
import { resolveDefaultContractTemplate } from "@/lib/server/contract-templates-data";
import { buildIsTestQuery } from "@/lib/server/test-data-filter";

/** @typedef {Record<string, unknown>} RawDoc */

/** @param {Record<string, unknown>[]} clauses */
function andQuery(...clauses) {
  const parts = clauses.filter((c) => c && typeof c === "object" && Object.keys(c).length > 0);
  if (!parts.length) return {};
  if (parts.length === 1) return /** @type {Record<string, unknown>} */ (parts[0]);
  return { $and: parts };
}

/**
 * Create a real DB draft for «Kontraktændring» (A10).
 * Prefills from the client's latest active/pending contract when available.
 *
 * @param {{
 *   clientId?: string;
 *   clientSlug?: string;
 *   includeTest?: boolean;
 *   label?: string;
 * }} input
 */
export async function createContractChangeDraft(input) {
  await connectDb();
  const scope = buildIsTestQuery(input.includeTest ? "all" : "production");

  /** @type {RawDoc | null} */
  let clientDoc = null;
  if (input.clientId && mongoose.Types.ObjectId.isValid(String(input.clientId))) {
    clientDoc = /** @type {RawDoc | null} */ (
      await Client.findOne(/** @type {RawDoc} */ (andQuery(scope, { _id: input.clientId }))).lean()
    );
  } else if (input.clientSlug) {
    clientDoc = /** @type {RawDoc | null} */ (
      await Client.findOne(
        /** @type {RawDoc} */ (andQuery(scope, { slug: String(input.clientSlug).trim() })),
      ).lean()
    );
  }
  if (!clientDoc) return { error: "Kunde ikke fundet", status: 404 };

  const previous = await Contract.findOne(
    /** @type {RawDoc} */ (
      andQuery(scope, {
        clientId: clientDoc._id,
        status: { $in: ["active", "notice", "pending_signature", "draft"] },
      })
    ),
  )
    .sort({ signedAt: -1, updatedAt: -1 })
    .lean();

  const template = await resolveDefaultContractTemplate(/** @type {RawDoc} */ (scope));
  const slug = String(clientDoc.slug ?? clientDoc._id);
  const nextVersion =
    previous && typeof previous.version === "number" ? previous.version + 1 : 1;
  const key = `ctr-${slug}-change-v${nextVersion}-${Date.now().toString(36)}`;

  const serviceLines =
    previous && Array.isArray(previous.serviceLines) ?
      previous.serviceLines.map((l) => ({
        key: String(l?.key ?? ""),
        name: String(l?.name ?? l?.key ?? ""),
        amount: Number(l?.amount ?? 0),
        billing: l?.billing,
        departmentKey: l?.departmentKey ? String(l.departmentKey) : undefined,
      }))
    : undefined;

  const label =
    typeof input.label === "string" && input.label.trim() ?
      input.label.trim()
    : previous ?
      `${String(previous.label ?? "Aftale")} — ændring`
    : `Kontraktændring — ${String(clientDoc.name ?? "kunde")}`;

  const noticeDays =
    previous && typeof previous.noticeDays === "number" ? previous.noticeDays
    : template && typeof template.defaultNoticeDays === "number" ? template.defaultNoticeDays
    : 90;
  const currency = String(previous?.currency ?? clientDoc.currency ?? "DKK");
  const value =
    previous && typeof previous.value === "number" ? previous.value
    : typeof clientDoc.retainerAmount === "number" ? clientDoc.retainerAmount
    : undefined;
  const contractType = previous ? String(previous.type ?? "retainer") : "retainer";
  const paymentTerms =
    previous && typeof previous.paymentTerms === "string" && previous.paymentTerms.trim() ?
      previous.paymentTerms.trim()
    : DEFAULT_PAYMENT_TERMS;
  const startDate = new Date();
  const primary = /** @type {{ name?: string } | undefined} */ (clientDoc.primaryContact);
  const signerName =
    typeof primary?.name === "string" && primary.name.trim() ? primary.name.trim() : "Kunden";

  /** Tidligere aftale er allerede renderet; skabelon-tekst skal have tokens løst, ellers lækker {{clientName}} osv. i preview/PDF. */
  let documentBodyMd =
    previous && typeof previous.documentBodyMd === "string" && previous.documentBodyMd.trim() ?
      previous.documentBodyMd
    : template ? String(template.documentBodyMd ?? "")
    : "";
  if (documentBodyMd && hasUnresolvedContractTokens(documentBodyMd)) {
    const vars = buildContractVars({
      clientName: String(clientDoc.name ?? ""),
      signerName,
      contractLabel: label,
      noticeDays,
      paymentTerms,
      cvr: typeof clientDoc.cvr === "string" ? clientDoc.cvr : "",
      value,
      currency,
      serviceLines: serviceLines?.map((l) => ({
        key: l.key,
        name: l.name,
        amount: l.amount,
        billing: l.billing ? String(l.billing) : undefined,
        departmentKey: l.departmentKey,
      })),
      type: contractType,
      startDate,
      renewalDate: previous?.renewalDate ? /** @type {Date} */ (previous.renewalDate) : undefined,
      endDate: previous?.endDate ? /** @type {Date} */ (previous.endDate) : undefined,
    });
    documentBodyMd = renderContractTemplateText(withAgreementDetails(documentBodyMd, vars), {
      ...vars,
      signingUrl: "",
      accessCode: "",
    });
  }

  const draft = await Contract.create({
    key,
    clientId: clientDoc._id,
    clientSlug: slug,
    type: contractType,
    label,
    value,
    currency,
    startDate,
    endDate: previous?.endDate,
    renewalDate: previous?.renewalDate,
    status: "draft",
    noticeDays,
    paymentTerms,
    documentBodyMd,
    termsSummary:
      (previous && typeof previous.termsSummary === "string" && previous.termsSummary) ||
      documentBodyMd.slice(0, 280),
    templateId: previous?.templateId ?? template?._id,
    version: nextVersion,
    previousContractId: previous?._id,
    servicesActive: Array.isArray(previous?.servicesActive) ?
      previous.servicesActive.map(String)
    : Array.isArray(clientDoc.servicesActive) ? clientDoc.servicesActive.map(String)
    : [],
    ...(serviceLines?.length ? { serviceLines } : {}),
    isTest: Boolean(clientDoc.isTest),
  });

  return {
    ok: true,
    contractId: String(draft._id),
    contractKey: key,
    version: nextVersion,
    previousContractId: previous?._id ? String(previous._id) : undefined,
    clientSlug: slug,
    clientName: String(clientDoc.name ?? ""),
  };
}

/**
 * Lazy-expire contracts whose endDate has passed (A8).
 * @param {{ includeTest?: boolean; limit?: number }} [opts]
 */
export async function expireContractsPastEndDate(opts = {}) {
  await connectDb();
  const scope = buildIsTestQuery(opts.includeTest ? "all" : "production");
  const now = new Date();
  const docs = await Contract.find(
    /** @type {RawDoc} */ (
      andQuery(scope, {
        status: { $in: ["active", "notice", "paused"] },
        endDate: { $lte: now },
      })
    ),
  ).limit(opts.limit ?? 100);

  let updated = 0;
  for (const doc of docs) {
    doc.status = "ended";
    await doc.save();
    updated += 1;
  }
  return { updated };
}
