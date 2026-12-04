import mongoose from "mongoose";

import {
  buildContractSigningUrl,
  CONTRACT_SIGNING_INVITE_TTL_MS,
  generateContractAccessCode,
  generateContractSigningToken,
  hashContractAccessCode,
  hashContractDocument,
} from "@/lib/contracts/signing-token";
import {
  isCustomOneOffKey,
  normalizeServiceBilling,
  summarizeServiceLines,
} from "@/lib/contracts/contract-services";
import { normalizePaymentTerms } from "@/lib/contracts/payment-terms";
import { buildContractVars, withAgreementDetails } from "@/lib/contracts/contract-vars";
import {
  hasUnresolvedContractTokens,
  renderContractTemplateText,
} from "@/lib/email/contract-template-render";
import Department from "@/lib/db/models/department";
import {
  findExistingClientForProspect,
  normalizeProspectInput,
} from "@/lib/server/contract-new-client";
import { sendPostmarkEmail } from "@/lib/email/postmark";
import Client from "@/lib/db/models/client";
import Contact from "@/lib/db/models/contact";
import Contract from "@/lib/db/models/contract";
import ContractSigningInvite from "@/lib/db/models/contract-signing-invite";
import ContractTemplate from "@/lib/db/models/contract-template";
import { connectDb } from "@/lib/db/mongoose";
import {
  ensureDefaultContractTemplate,
  resolveDefaultContractTemplate,
} from "@/lib/server/contract-templates-data";
import { loadContractServiceMap } from "@/lib/server/contract-services-data";
import { buildIsTestQuery } from "@/lib/server/test-data-filter";

/** @param {Record<string, unknown>[]} clauses */
function andQuery(...clauses) {
  const parts = clauses.filter((c) => c && typeof c === "object" && Object.keys(c).length > 0);
  if (!parts.length) return {};
  if (parts.length === 1) return /** @type {Record<string, unknown>} */ (parts[0]);
  return { $and: parts };
}

/** @typedef {Record<string, unknown>} RawDoc */

/**
 * @param {string} clientId
 * @param {RawDoc} scope
 */
async function loadContacts(clientId, scope) {
  const docs = await Contact.find(
    /** @type {RawDoc} */ (andQuery(scope, { clientId })),
  )
    .sort({ isPrimary: -1, name: 1 })
    .lean();
  return (Array.isArray(docs) ? docs : []).map((row) => {
    const r = /** @type {RawDoc} */ (row);
    return {
      id: r._id != null ? String(r._id) : "",
      name: String(r.name ?? ""),
      email: typeof r.email === "string" ? r.email.trim().toLowerCase() : "",
      isPrimary: Boolean(r.isPrimary),
    };
  });
}

/**
 * @param {RawDoc} clientDoc
 * @param {string | undefined} contactEmail
 * @param {RawDoc} scope
 */
async function resolveSigner(clientDoc, contactEmail, scope) {
  const contacts = await loadContacts(String(clientDoc._id), scope);
  const wanted = typeof contactEmail === "string" ? contactEmail.trim().toLowerCase() : "";

  if (wanted) {
    const hit = contacts.find((c) => c.email === wanted);
    if (hit?.email) return { email: hit.email, name: hit.name || wanted };
    return { email: wanted, name: wanted.split("@")[0] ?? wanted };
  }

  const primary = contacts.find((c) => c.isPrimary && c.email) ?? contacts.find((c) => c.email);
  if (primary?.email) return { email: primary.email, name: primary.name || primary.email };

  const pc = clientDoc.primaryContact;
  if (pc && typeof pc === "object" && typeof pc.email === "string" && pc.email.trim()) {
    return {
      email: pc.email.trim().toLowerCase(),
      name: typeof pc.name === "string" && pc.name.trim() ? pc.name.trim() : pc.email.trim(),
    };
  }

  return null;
}

/**
 * Keep only known service-line keys and return their display names.
 * @param {unknown} raw
 * @param {RawDoc} scope
 */
async function resolveServices(raw, scope) {
  const keys = [
    ...new Set((Array.isArray(raw) ? raw : []).map((k) => String(k ?? "").trim()).filter(Boolean)),
  ];
  if (!keys.length) return { keys: /** @type {string[]} */ ([]), labels: /** @type {string[]} */ ([]) };
  const deps = await Department.find(
    /** @type {RawDoc} */ (andQuery(scope, { key: { $in: keys } })),
  )
    .select("key name")
    .lean();
  const byKey = new Map(deps.map((d) => [String(d.key), String(d.name ?? d.key)]));
  const known = keys.filter((k) => byKey.has(k));
  return { keys: known, labels: known.map((k) => byKey.get(k) ?? k) };
}

/**
 * Normalise service lines against the (active) service catalogue and snapshot name, billing and
 * department onto each line. Katalog-nøgler slås op; ad-hoc engangs (`custom-oneoff-*` + navn)
 * accepteres uden katalog-match, så engangssalg ikke er begrænset til foruddefinerede services.
 * @param {unknown} raw
 * @param {boolean | undefined} includeTest
 */
async function resolveServiceLines(raw, includeTest) {
  const input = (Array.isArray(raw) ? raw : []).flatMap((l) => {
    const key = String(l?.key ?? "").trim();
    const amount = Number(l?.amount ?? 0);
    if (!key) return [];
    return [
      {
        key,
        amount: Number.isFinite(amount) && amount > 0 ? amount : 0,
        name: typeof l?.name === "string" ? l.name.trim() : "",
        billing: l?.billing,
        departmentKey:
          typeof l?.departmentKey === "string" ? l.departmentKey.trim() : "",
      },
    ];
  });
  if (!input.length) return [];
  const catalogue = await loadContractServiceMap({ includeTest });
  return input.flatMap((l) => {
    const s = catalogue.get(l.key);
    if (s) {
      return [
        {
          key: s.key,
          name: s.name,
          amount: l.amount,
          billing: s.billing,
          ...(s.departmentKey ? { departmentKey: s.departmentKey } : {}),
        },
      ];
    }
    // Ad-hoc engangs: kræver custom-nøgle + navn; beløb må gerne være 0 indtil underskrift/preview.
    const billing = normalizeServiceBilling(l.billing);
    if (isCustomOneOffKey(l.key) && l.name && billing === "one_off") {
      return [
        {
          key: l.key,
          name: l.name,
          amount: l.amount,
          billing: "one_off",
          ...(l.departmentKey ? { departmentKey: l.departmentKey } : {}),
        },
      ];
    }
    return [];
  });
}

/**
 * @param {{
 *   clientId?: string;
 *   clientSlug?: string;
 *   newClient?: Record<string, unknown>;
 *   servicesActive?: string[];
 *   serviceLines?: Array<{ key: string; amount: number; name?: string; billing?: string; departmentKey?: string }>;
 *   templateKey?: string;
 *   templateId?: string;
 *   label?: string;
 *   type?: string;
 *   value?: number;
 *   currency?: string;
 *   noticeDays?: number;
 *   paymentTerms?: string;
 *   documentBodyMd?: string;
 *   contactEmail?: string;
 *   startDate?: string;
 *   renewalDate?: string;
 *   endDate?: string;
 *   customTermsMd?: string;
 *   sentByUserId?: string;
 *   includeTest?: boolean;
 * }} input
 */
export async function createAndSendContractForSignature(input) {
  await connectDb();
  await ensureDefaultContractTemplate({ includeTest: input.includeTest });

  const scope = buildIsTestQuery(input.includeTest ? "all" : "production");

  /** @type {RawDoc | null} */
  let clientDoc = null;
  /** @type {Record<string, unknown> | null} */
  let prospect = null;
  /** @type {{ email: string; name: string } | null} */
  let signer = null;

  if (input.newClient) {
    // Ny kunde: oprettes først når kontrakten underskrives
    const parsed = normalizeProspectInput(input.newClient);
    if ("error" in parsed) return { error: parsed.error, status: 400 };
    prospect = parsed.prospect;

    const existing = await findExistingClientForProspect(
      { name: String(prospect.name), domain: prospect.domain ? String(prospect.domain) : undefined },
      /** @type {RawDoc} */ (scope),
    );
    if (existing) {
      return {
        error: `«${String(existing.name)}» findes allerede som kunde — vælg den under «Eksisterende kunde» i stedet.`,
        status: 409,
      };
    }
    const overrideEmail = (input.contactEmail ?? "").trim().toLowerCase();
    signer = {
      email: overrideEmail || String(prospect.contactEmail),
      name: String(prospect.contactName),
    };
  } else {
    if (input.clientId && mongoose.Types.ObjectId.isValid(String(input.clientId))) {
      clientDoc = /** @type {RawDoc | null} */ (
        await Client.findOne(
          /** @type {RawDoc} */ (andQuery(scope, { _id: input.clientId })),
        ).lean()
      );
    } else if (input.clientSlug) {
      clientDoc = /** @type {RawDoc | null} */ (
        await Client.findOne(
          /** @type {RawDoc} */ (andQuery(scope, { slug: String(input.clientSlug).trim() })),
        ).lean()
      );
    }

    if (!clientDoc) return { error: "Kunde ikke fundet", status: 404 };

    signer = await resolveSigner(clientDoc, input.contactEmail, scope);
    if (!signer?.email) {
      return {
        error: "Ingen e-mail fundet til underskriver. Tilføj en kontakt på kunden.",
        status: 400,
      };
    }
  }
  const serviceLines = await resolveServiceLines(input.serviceLines, input.includeTest);
  // Kundens aktive services = afdelingerne bag de løbende/årlige linjer (engangssalg tæller ikke med).
  const services = await resolveServices(
    [
      ...(input.servicesActive ?? []),
      ...serviceLines.flatMap((l) =>
        l.billing !== "one_off" && l.departmentKey ? [l.departmentKey] : [],
      ),
    ],
    /** @type {RawDoc} */ (scope),
  );

  /** @type {RawDoc | null} */
  let template = null;
  if (input.templateId && mongoose.Types.ObjectId.isValid(String(input.templateId))) {
    template = /** @type {RawDoc | null} */ (
      await ContractTemplate.findOne(
        /** @type {RawDoc} */ (andQuery(scope, { _id: input.templateId, active: true })),
      ).lean()
    );
  } else if (input.templateKey) {
    template = /** @type {RawDoc | null} */ (
      await ContractTemplate.findOne(
        /** @type {RawDoc} */ (
          andQuery(scope, { key: String(input.templateKey).trim(), active: true })
        ),
      ).lean()
    );
  }
  if (!template) {
    template = await resolveDefaultContractTemplate(/** @type {RawDoc} */ (scope));
  }
  if (!template) return { error: "Ingen kontrakt-skabelon fundet", status: 400 };

  const clientName = String(prospect ? prospect.name : (clientDoc?.name ?? "Kunden"));
  const label =
    String(input.label ?? "").trim() ||
    String(template.name ?? "Samarbejdsaftale");
  const noticeDays =
    typeof input.noticeDays === "number" && Number.isFinite(input.noticeDays) ?
      input.noticeDays
    : typeof template.defaultNoticeDays === "number" ?
      template.defaultNoticeDays
    : 90;
  const paymentTerms = normalizePaymentTerms(input.paymentTerms);

  // Løbende aftaler: engangs- og årlige linjer (fx Web engangs) indgår ikke i den månedlige værdi (MRR).
  const effType = String(input.type ?? template.defaultType ?? "retainer");
  const linesSummary = summarizeServiceLines(serviceLines, effType);
  const value =
    linesSummary.all > 0 ? linesSummary.value
    : typeof input.value === "number" && Number.isFinite(input.value) ? input.value
    : undefined;
  const currency =
    typeof input.currency === "string" && input.currency.trim() ? input.currency : "DKK";
  const startDate = input.startDate ? new Date(input.startDate) : new Date();
  const renewalDate = input.renewalDate ? new Date(input.renewalDate) : undefined;
  const endDate = input.endDate ? new Date(input.endDate) : undefined;

  const vars = buildContractVars({
    clientName,
    signerName: signer.name,
    contractLabel: label,
    noticeDays,
    paymentTerms,
    cvr: String(prospect ? (prospect.cvr ?? "") : (clientDoc?.cvr ?? "")),
    value,
    currency,
    serviceLabels: services.labels,
    serviceLines,
    type: String(input.type ?? template.defaultType ?? "retainer"),
    startDate,
    renewalDate,
    endDate,
    customTermsMd: typeof input.customTermsMd === "string" ? input.customTermsMd : undefined,
  });

  const documentSource = withAgreementDetails(
    typeof input.documentBodyMd === "string" && input.documentBodyMd.trim() ?
      input.documentBodyMd
    : String(template.documentBodyMd ?? ""),
    vars,
  );

  const documentBodyMd = renderContractTemplateText(documentSource, {
    ...vars,
    signingUrl: "",
    accessCode: "",
  });
  const documentHash = hashContractDocument(documentBodyMd);

  const contractType = ["retainer", "project", "one_off", "subscription"].includes(
    String(input.type ?? template.defaultType),
  )
    ? String(input.type ?? template.defaultType)
    : "retainer";

  const slug =
    clientDoc ?
      String(clientDoc.slug ?? clientDoc._id)
    : `prospect-${String(prospect?.domain || prospect?.name || "kunde")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")}`;
  const key = `ctr-${slug}-${Date.now().toString(36)}`;

  const contract = await Contract.create({
    key,
    ...(clientDoc ? { clientId: clientDoc._id, clientSlug: slug } : { prospect }),
    type: contractType,
    label,
    value,
    currency,
    startDate,
    renewalDate,
    ...(endDate && !Number.isNaN(endDate.getTime()) ? { endDate } : {}),
    servicesActive: services.keys,
    ...(serviceLines.length ? { serviceLines } : {}),
    status: "pending_signature",
    termsSummary: documentBodyMd.slice(0, 280),
    documentBodyMd,
    noticeDays,
    paymentTerms,
    templateId: template._id,
    version: 1,
    isTest: Boolean(input.includeTest) || Boolean(clientDoc?.isTest),
  });

  return sendSigningInviteForContract({
    contractId: String(contract._id),
    contactEmail: signer.email,
    includeTest: input.includeTest,
    sentByUserId: input.sentByUserId,
  });
}

/**
 * @param {{
 *   contractId: string;
 *   contactEmail?: string;
 *   includeTest?: boolean;
 *   sentByUserId?: string;
 * }} input
 */
export async function sendSigningInviteForContract(input) {
  await connectDb();
  const scope = buildIsTestQuery(input.includeTest ? "all" : "production");

  const id = String(input.contractId ?? "").trim();
  /** @type {RawDoc[]} */
  const keyOrId = [];
  if (mongoose.Types.ObjectId.isValid(id)) keyOrId.push({ _id: new mongoose.Types.ObjectId(id) });
  keyOrId.push({ key: id });

  const contract = await Contract.findOne(
    /** @type {RawDoc} */ (andQuery(scope, { $or: keyOrId })),
  );
  if (!contract) return { error: "Kontrakt ikke fundet", status: 404 };

  const prospect = /** @type {RawDoc | null} */ (
    !contract.clientId && contract.prospect ? JSON.parse(JSON.stringify(contract.prospect)) : null
  );

  /** @type {RawDoc | null} */
  let clientDoc = null;
  /** @type {{ email: string; name: string } | null} */
  let signer = null;
  if (prospect) {
    // Ny kunde — findes ikke i CRM'et før kontrakten er underskrevet
    const override = (input.contactEmail ?? "").trim().toLowerCase();
    signer = {
      email: override || String(prospect.contactEmail ?? ""),
      name: String(prospect.contactName ?? prospect.contactEmail ?? ""),
    };
  } else {
    clientDoc = /** @type {RawDoc | null} */ (
      await Client.findOne(
        /** @type {RawDoc} */ (andQuery(scope, { _id: contract.clientId })),
      ).lean()
    );
    if (!clientDoc) return { error: "Kunde ikke fundet", status: 404 };
    signer = await resolveSigner(clientDoc, input.contactEmail, scope);
  }
  if (!signer?.email) {
    return { error: "Ingen e-mail til underskriver", status: 400 };
  }

  /** @type {RawDoc | null} */
  let template = null;
  if (contract.templateId) {
    template = /** @type {RawDoc | null} */ (
      await ContractTemplate.findById(contract.templateId).lean()
    );
  }
  if (!template) {
    template = await resolveDefaultContractTemplate(/** @type {RawDoc} */ (scope));
  }
  if (!template) return { error: "Ingen skabelon", status: 400 };

  await ContractSigningInvite.updateMany(
    {
      contractId: contract._id,
      status: { $in: ["pending", "unlocked"] },
    },
    { $set: { status: "revoked" } },
  );

  const clientName = String(prospect ? prospect.name : (clientDoc?.name ?? "Kunden"));
  const label = String(contract.label ?? template.name ?? "Aftale");

  const services = await resolveServices(contract.servicesActive, /** @type {RawDoc} */ (scope));
  const contractVars = buildContractVars({
    clientName,
    signerName: signer.name,
    contractLabel: label,
    noticeDays: contract.noticeDays ?? 90,
    paymentTerms:
      typeof contract.paymentTerms === "string" && contract.paymentTerms.trim() ?
        contract.paymentTerms.trim()
      : undefined,
    cvr: String(prospect ? (prospect.cvr ?? "") : (clientDoc?.cvr ?? "")),
    value: typeof contract.value === "number" ? contract.value : undefined,
    currency: String(contract.currency ?? "DKK"),
    serviceLabels: services.labels,
    serviceLines:
      Array.isArray(contract.serviceLines) ?
        contract.serviceLines.map((l) => ({
          key: String(l.key),
          name: String(l.name ?? l.key),
          amount: Number(l.amount ?? 0),
          billing: l.billing ? String(l.billing) : undefined,
          departmentKey: l.departmentKey ? String(l.departmentKey) : undefined,
        }))
      : undefined,
    type: String(contract.type ?? "retainer"),
    startDate: contract.startDate,
    renewalDate: contract.renewalDate,
    endDate: contract.endDate,
  });

  let documentBodyMd =
    typeof contract.documentBodyMd === "string" && contract.documentBodyMd.trim() ?
      contract.documentBodyMd
    : String(template.documentBodyMd ?? "");
  if (hasUnresolvedContractTokens(documentBodyMd)) {
    documentBodyMd = renderContractTemplateText(
      withAgreementDetails(documentBodyMd, contractVars),
      { ...contractVars, signingUrl: "", accessCode: "" },
    );
    contract.documentBodyMd = documentBodyMd;
    if (!contract.termsSummary) contract.termsSummary = documentBodyMd.slice(0, 280);
  }
  const documentHash = hashContractDocument(documentBodyMd);

  const token = generateContractSigningToken();
  const accessCode = generateContractAccessCode();
  const signingUrl = buildContractSigningUrl(token);
  const expiresAt = new Date(Date.now() + CONTRACT_SIGNING_INVITE_TTL_MS);

  const emailVars = {
    ...contractVars,
    signingUrl,
    accessCode,
  };

  const subject = renderContractTemplateText(String(template.subject ?? "Underskriv aftale"), emailVars);
  const textBody = renderContractTemplateText(String(template.emailBodyMd ?? ""), emailVars);

  const invite = await ContractSigningInvite.create({
    token,
    accessCodeHash: hashContractAccessCode(accessCode),
    contractId: contract._id,
    ...(clientDoc ?
      { clientId: clientDoc._id, clientSlug: String(clientDoc.slug ?? clientDoc._id) }
    : {}),
    clientName,
    templateId: template._id,
    signerEmail: signer.email,
    signerName: signer.name,
    status: "pending",
    expiresAt,
    documentBodyMd,
    documentHash,
    ...(input.sentByUserId && mongoose.Types.ObjectId.isValid(String(input.sentByUserId)) ?
      { sentByUserId: new mongoose.Types.ObjectId(String(input.sentByUserId)) }
    : {}),
    isTest: Boolean(contract.isTest),
  });

  try {
    const sent = await sendPostmarkEmail({
      to: signer.email,
      subject,
      textBody,
      kind: "contract",
      signingUrl,
      accessCode,
      clientName,
      contractLabel: label,
      senderName: "Searchmind",
      expiresLabel: "30 dage",
      tag: "contract-signing",
    });

    invite.postmarkMessageId = sent.messageId;
    await invite.save();

    contract.status = "pending_signature";
    contract.documentBodyMd = documentBodyMd;
    if (!contract.termsSummary) contract.termsSummary = documentBodyMd.slice(0, 280);
    await contract.save();

    return {
      ok: true,
      contractId: String(contract._id),
      contractKey: contract.key ? String(contract.key) : String(contract._id),
      inviteId: String(invite._id),
      signerEmail: signer.email,
      expiresAt: expiresAt.toISOString(),
      // Only returned for local/dev convenience — never log in production UIs long-term
      debugAccessCode: process.env.NODE_ENV === "development" ? accessCode : undefined,
    };
  } catch (err) {
    await ContractSigningInvite.deleteOne({ _id: invite._id });
    const message = err instanceof Error ? err.message : "Kunne ikke sende e-mail";
    return { error: message, status: 502 };
  }
}
