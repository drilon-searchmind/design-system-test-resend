import mongoose from "mongoose";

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

  const draft = await Contract.create({
    key,
    clientId: clientDoc._id,
    clientSlug: slug,
    type: previous ? String(previous.type ?? "retainer") : "retainer",
    label,
    value: previous && typeof previous.value === "number" ? previous.value : clientDoc.retainerAmount,
    currency: String(previous?.currency ?? clientDoc.currency ?? "DKK"),
    startDate: new Date(),
    endDate: previous?.endDate,
    renewalDate: previous?.renewalDate,
    status: "draft",
    noticeDays:
      previous && typeof previous.noticeDays === "number" ? previous.noticeDays
      : template && typeof template.defaultNoticeDays === "number" ? template.defaultNoticeDays
      : 90,
    documentBodyMd:
      previous && typeof previous.documentBodyMd === "string" ? previous.documentBodyMd
      : template ? String(template.documentBodyMd ?? "")
      : "",
    termsSummary: previous && typeof previous.termsSummary === "string" ? previous.termsSummary : "",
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
