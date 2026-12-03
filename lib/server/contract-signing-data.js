import mongoose from "mongoose";

import {
  CONTRACT_SIGNING_CONSENT_TEXT,
  hashContractDocument,
  isValidContractSigningToken,
  verifyContractAccessCode,
} from "@/lib/contracts/signing-token";
import Client from "@/lib/db/models/client";
import Contract from "@/lib/db/models/contract";
import ContractSignature from "@/lib/db/models/contract-signature";
import ContractSigningInvite from "@/lib/db/models/contract-signing-invite";
import { connectDb } from "@/lib/db/mongoose";
import { applyContractToExistingClient } from "@/lib/server/contract-apply-commercial";
import {
  createClientFromProspectContract,
  notifyUsersContractSigned,
} from "@/lib/server/contract-new-client";
import { createNotification } from "@/lib/server/notifications-data";
import { sendPostmarkEmail } from "@/lib/email/postmark";
import { routes } from "@/config/routes";
import User from "@/lib/db/models/user";
import { env } from "@/lib/env";

/** @typedef {Record<string, unknown>} RawDoc */

/**
 * @param {InstanceType<typeof ContractSigningInvite>} invite
 * @param {InstanceType<typeof Contract> | null} [contract]
 */
function buildEvidenceFromInvite(invite, contract = null) {
  /** @type {Array<{ label: string; at?: string; detail?: string }>} */
  const evidence = [];
  if (invite.sentAt) {
    evidence.push({
      label: "Sendt til underskrift",
      at: invite.sentAt instanceof Date ? invite.sentAt.toISOString() : String(invite.sentAt),
      detail: String(invite.signerEmail ?? ""),
    });
  }
  const opened = (invite.viewEvents ?? []).find((e) => e.kind === "opened");
  if (opened?.at) {
    evidence.push({
      label: "Link åbnet",
      at: opened.at instanceof Date ? opened.at.toISOString() : String(opened.at),
    });
  }
  if (invite.unlockedAt) {
    evidence.push({
      label: "Adgang verificeret",
      at:
        invite.unlockedAt instanceof Date ?
          invite.unlockedAt.toISOString()
        : String(invite.unlockedAt),
    });
  }
  const pageViews = (invite.viewEvents ?? []).filter((e) => e.kind === "page_view");
  if (pageViews.length) {
    const last = pageViews[pageViews.length - 1];
    const secs =
      typeof last.durationMs === "number" ? Math.round(last.durationMs / 1000) : undefined;
    evidence.push({
      label: "Dokument læst",
      at: last.at instanceof Date ? last.at.toISOString() : String(last.at ?? ""),
      detail:
        [
          secs != null ? `${secs}s` : null,
          typeof last.scrollPct === "number" ? `scroll ${last.scrollPct}%` : null,
        ]
          .filter(Boolean)
          .join(" · ") || undefined,
    });
  }
  if (invite.signedAt) {
    evidence.push({
      label: "Underskrevet",
      at: invite.signedAt instanceof Date ? invite.signedAt.toISOString() : String(invite.signedAt),
    });
  }
  if (contract?.signatureDocumentHash || invite.documentHash) {
    evidence.push({
      label: "Forseglet (dokument-hash)",
      at:
        invite.signedAt instanceof Date ? invite.signedAt.toISOString()
        : invite.signedAt ? String(invite.signedAt)
        : undefined,
      detail: String(contract?.signatureDocumentHash ?? invite.documentHash ?? "").slice(0, 16) + "…",
    });
  }
  return evidence;
}

/**
 * Notify seller/users once when the recipient first opens the signing link.
 * @param {InstanceType<typeof ContractSigningInvite>} invite
 */
async function notifySellerContractOpened(invite) {
  if (invite.sellerViewNotifiedAt) return;
  invite.sellerViewNotifiedAt = new Date();
  await invite.save();

  const contract = await Contract.findById(invite.contractId).select("label key clientSlug").lean();
  const label =
    contract && typeof contract === "object" ?
      String(contract.label ?? "Aftale")
    : "Aftale";
  const hrefKey =
    contract && typeof contract === "object" ?
      String(contract.key ?? contract._id ?? invite.contractId)
    : String(invite.contractId);
  const href = `${routes.contracts}/${encodeURIComponent(hrefKey)}`;
  const title = `${invite.clientName || "Kunden"} har åbnet aftalen`;
  const body = `${invite.signerEmail || "Modtager"} har åbnet «${label}».`;

  try {
    const users =
      invite.sentByUserId ?
        await User.find({ _id: invite.sentByUserId }).select("_id email name").lean()
      : await User.find({ isAdmin: true }).select("_id email name").limit(20).lean();

    await Promise.allSettled(
      users.map((u) =>
        createNotification({
          userId: u._id,
          type: "contract_viewed",
          title,
          body,
          href,
          actorDisplayName: String(invite.signerName || invite.signerEmail || "Kunde"),
          contextTitle: label,
          isTest: Boolean(invite.isTest),
        }),
      ),
    );

    const mailTo =
      users.find((u) => typeof u.email === "string" && u.email.includes("@"))?.email ||
      env.POSTMARK_FROM_EMAIL;
    if (mailTo && env.POSTMARK_API_TOKEN) {
      const app = String(env.NEXT_PUBLIC_APP_URL ?? "").replace(/\/$/, "");
      await sendPostmarkEmail({
        to: String(mailTo),
        subject: title,
        textBody: `${body}\n\nSe forløbet her:\n${app}${href}\n`,
        kind: "plain",
        tag: "contract-viewed",
      }).catch(() => {});
    }
  } catch {
    /* best effort */
  }
}

/**
 * @param {import('next/server').NextRequest | Request} req
 */
export function extractClientIp(req) {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 128);
  }
  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp.trim().slice(0, 128);
  return "";
}

/**
 * @param {string} token
 */
async function loadInviteByToken(token) {
  if (!isValidContractSigningToken(token)) return null;
  await connectDb();
  const invite = await ContractSigningInvite.findOne({ token: token.trim() });
  return invite;
}

/**
 * @param {InstanceType<typeof ContractSigningInvite>} invite
 */
function invitePublicStatus(invite) {
  if (!invite) return "invalid";
  if (invite.status === "revoked") return "invalid";
  if (invite.status === "signed" || invite.signedAt) return "signed";
  if (invite.expiresAt && new Date(invite.expiresAt).getTime() < Date.now()) return "expired";
  if (invite.status === "unlocked") return "unlocked";
  return "pending";
}

/**
 * @param {string} token
 */
export async function getContractSigningSession(token) {
  const invite = await loadInviteByToken(token);
  if (!invite) {
    return { status: /** @type {const} */ ("invalid") };
  }

  const status = invitePublicStatus(invite);
  const client =
    invite.clientId ? await Client.findById(invite.clientId).select("name").lean() : null;
  const contract = await Contract.findById(invite.contractId)
    .select(
      "label type noticeDays version startDate endDate signatureDocumentHash signedByName signedByEmail signedByTitle signedByCompany signatureIp signedAt prospect",
    )
    .lean();

  const clientName =
    client && typeof client === "object" ? String(client.name ?? "Kunden")
    : typeof invite.clientName === "string" && invite.clientName ? invite.clientName
    : "Kunden";

  const formatDa = (d) => {
    if (!d) return "";
    const date = d instanceof Date ? d : new Date(String(d));
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleDateString("da-DK", { day: "numeric", month: "long", year: "numeric" });
  };

  const prospect =
    contract && typeof contract === "object" && contract.prospect && typeof contract.prospect === "object" ?
      /** @type {Record<string, unknown>} */ (contract.prospect)
    : null;

  const base = {
    status,
    clientName,
    contractLabel:
      contract && typeof contract === "object" ?
        String(contract.label ?? "Samarbejdsaftale")
      : "Samarbejdsaftale",
    signerEmail: String(invite.signerEmail ?? ""),
    signerNameHint: typeof invite.signerName === "string" ? invite.signerName : "",
    expiresAt: invite.expiresAt instanceof Date ? invite.expiresAt.toISOString() : undefined,
    cvr: prospect?.cvr ? String(prospect.cvr) : "",
    startDateLabel:
      contract && typeof contract === "object" ? formatDa(contract.startDate) : "",
    endDateLabel: contract && typeof contract === "object" ? formatDa(contract.endDate) : "",
    evidence: buildEvidenceFromInvite(invite, /** @type {never} */ (contract)),
  };

  if (status === "unlocked" || status === "signed") {
    return {
      ...base,
      documentBodyMd: String(invite.documentBodyMd ?? ""),
      consentText: CONTRACT_SIGNING_CONSENT_TEXT,
      signature:
        status === "signed" && contract && typeof contract === "object" ?
          {
            name: String(contract.signedByName ?? ""),
            email: String(contract.signedByEmail ?? invite.signerEmail ?? ""),
            title: String(contract.signedByTitle ?? ""),
            company: String(contract.signedByCompany ?? ""),
            signedAt:
              contract.signedAt instanceof Date ?
                contract.signedAt.toISOString()
              : invite.signedAt instanceof Date ? invite.signedAt.toISOString()
              : undefined,
            ip: String(contract.signatureIp ?? ""),
            hash: String(contract.signatureDocumentHash ?? invite.documentHash ?? ""),
          }
        : null,
    };
  }

  return base;
}

/**
 * @param {{ token: string; accessCode: string }} input
 */
export async function unlockContractSigningSession(input) {
  const invite = await loadInviteByToken(input.token);
  if (!invite) return { error: "Ugyldigt link", status: 404 };

  const status = invitePublicStatus(invite);
  if (status === "signed") return { error: "Aftalen er allerede underskrevet", status: 409 };
  if (status === "expired") return { error: "Linket er udløbet", status: 410 };
  if (status === "invalid") return { error: "Ugyldigt link", status: 404 };

  if (!verifyContractAccessCode(input.accessCode, String(invite.accessCodeHash ?? ""))) {
    return { error: "Forkert adgangskode", status: 401 };
  }

  invite.status = "unlocked";
  invite.unlockedAt = new Date();
  if (!Array.isArray(invite.viewEvents)) invite.viewEvents = [];
  invite.viewEvents.push({
    at: new Date(),
    kind: "unlocked",
  });
  await invite.save();

  return getContractSigningSession(input.token);
}

/**
 * Log a GetAccept-style view/open event on the signing invite.
 * @param {{ token: string; kind?: 'opened' | 'page_view'; page?: number; ip?: string; userAgent?: string; durationMs?: number; scrollPct?: number }} input
 */
export async function trackContractSigningView(input) {
  const invite = await loadInviteByToken(input.token);
  if (!invite) return { error: "Ugyldigt link", status: 404 };
  const status = invitePublicStatus(invite);
  if (status === "invalid" || status === "expired") {
    return { error: "Linket er ugyldigt eller udløbet", status: 410 };
  }
  if (!Array.isArray(invite.viewEvents)) invite.viewEvents = [];
  const kind = input.kind === "page_view" ? "page_view" : "opened";
  const isFirstOpen =
    kind === "opened" && !invite.viewEvents.some((e) => e.kind === "opened") && !invite.sellerViewNotifiedAt;
  invite.viewEvents.push({
    at: new Date(),
    kind,
    page: typeof input.page === "number" ? input.page : undefined,
    ip: input.ip ? String(input.ip).slice(0, 64) : undefined,
    userAgent: input.userAgent ? String(input.userAgent).slice(0, 300) : undefined,
    durationMs: typeof input.durationMs === "number" ? input.durationMs : undefined,
    scrollPct: typeof input.scrollPct === "number" ? input.scrollPct : undefined,
  });
  // Cap history to keep documents small
  if (invite.viewEvents.length > 200) {
    invite.viewEvents = invite.viewEvents.slice(-200);
  }
  await invite.save();
  if (isFirstOpen) {
    void notifySellerContractOpened(invite).catch(() => {});
  }
  return { ok: true, count: invite.viewEvents.length };
}

/**
 * @param {{
 *   token: string;
 *   signerName: string;
 *   signerTitle?: string;
 *   signerCompany?: string;
 *   consentAccepted: boolean;
 *   ipAddress?: string;
 *   userAgent?: string;
 * }} input
 */
export async function submitContractSignature(input) {
  const invite = await loadInviteByToken(input.token);
  if (!invite) return { error: "Ugyldigt link", status: 404 };

  const status = invitePublicStatus(invite);
  if (status === "signed") return { error: "Aftalen er allerede underskrevet", status: 409 };
  if (status === "expired") return { error: "Linket er udløbet", status: 410 };
  if (status !== "unlocked") {
    return { error: "Indtast adgangskoden først", status: 403 };
  }

  const signerName = String(input.signerName ?? "").trim();
  if (signerName.length < 2) return { error: "Angiv fulde navn", status: 400 };
  if (!input.consentAccepted) {
    return { error: "Du skal acceptere vilkårene for at underskrive", status: 400 };
  }

  const contract = await Contract.findById(invite.contractId);
  if (!contract) return { error: "Kontrakt ikke fundet", status: 404 };

  const documentBodyMd = String(invite.documentBodyMd ?? contract.documentBodyMd ?? "");
  const documentHash = hashContractDocument(documentBodyMd);
  if (documentHash !== String(invite.documentHash ?? "")) {
    return { error: "Dokumentet er ændret siden udsendelse. Bed om et nyt link.", status: 409 };
  }

  const signedAt = new Date();
  const consentText = CONTRACT_SIGNING_CONSENT_TEXT;

  // Kontrakt til en ny kunde: kunden oprettes nu, hvor aftalen accepteres
  /** @type {Record<string, unknown> | null} */
  let newClientDoc = null;
  let clientCreated = false;
  if (!contract.clientId && contract.prospect) {
    try {
      const res = await createClientFromProspectContract(
        /** @type {never} */ (contract),
        { signedAt },
      );
      newClientDoc = res.client;
      clientCreated = res.created;
    } catch (err) {
      const message = err instanceof Error ? err.message : "ukendt fejl";
      return { error: `Kunden kunne ikke oprettes (${message}). Prøv igen.`, status: 500 };
    }
  }
  const resolvedClientId = newClientDoc?._id ?? contract.clientId ?? invite.clientId;

  const signature = await ContractSignature.create({
    contractId: contract._id,
    inviteId: invite._id,
    clientId: resolvedClientId,
    signerName,
    signerEmail: String(invite.signerEmail ?? "").toLowerCase(),
    signerTitle: typeof input.signerTitle === "string" ? input.signerTitle.trim() : "",
    signerCompany: typeof input.signerCompany === "string" ? input.signerCompany.trim() : "",
    signedAt,
    ipAddress: typeof input.ipAddress === "string" ? input.ipAddress.slice(0, 128) : "",
    userAgent: typeof input.userAgent === "string" ? input.userAgent.slice(0, 512) : "",
    consentText,
    consentAccepted: true,
    documentHash,
    documentBodyMd,
    contractVersion: typeof contract.version === "number" ? contract.version : 1,
    isTest: Boolean(contract.isTest),
  });

  invite.status = "signed";
  invite.signedAt = signedAt;
  invite.signatureId = signature._id;
  if (!Array.isArray(invite.viewEvents)) invite.viewEvents = [];
  invite.viewEvents.push({
    at: signedAt,
    kind: "signed",
    ip: typeof input.ipAddress === "string" ? input.ipAddress.slice(0, 64) : undefined,
    userAgent: typeof input.userAgent === "string" ? input.userAgent.slice(0, 300) : undefined,
  });
  if (newClientDoc) {
    invite.clientId = /** @type {never} */ (newClientDoc._id);
    invite.clientSlug = String(newClientDoc.slug ?? "");
  }
  await invite.save();

  if (newClientDoc) {
    contract.clientId = /** @type {never} */ (newClientDoc._id);
    contract.clientSlug = String(newClientDoc.slug ?? "");
    if (clientCreated) contract.clientCreatedAt = signedAt;
  }
  contract.status = "active";
  contract.signedAt = signedAt;
  contract.signedBy = signerName;
  contract.signedByName = signerName;
  contract.signedByEmail = String(invite.signerEmail ?? "").toLowerCase();
  contract.signedByTitle =
    typeof input.signerTitle === "string" ? input.signerTitle.trim() : "";
  contract.signedByCompany =
    typeof input.signerCompany === "string" ? input.signerCompany.trim() : "";
  contract.signatureIp = typeof input.ipAddress === "string" ? input.ipAddress.slice(0, 128) : "";
  contract.signatureUserAgent =
    typeof input.userAgent === "string" ? input.userAgent.slice(0, 512) : "";
  contract.signatureDocumentHash = documentHash;
  contract.signatureId = signature._id;
  contract.consentAcceptedAt = signedAt;
  contract.documentBodyMd = documentBodyMd;
  if (!contract.startDate) contract.startDate = signedAt;

  // Tillæg/opsalg til eksisterende kunde: læg servicelinjer, web og serviceaftale oven i kundens beløb
  if (contract.clientId) {
    try {
      await applyContractToExistingClient(/** @type {never} */ (contract), {
        signedAt,
        by: signerName,
        clientCreatedNow: clientCreated,
      });
    } catch {
      /* må aldrig fælde selve underskriften */
    }
  }
  await contract.save();

  // Besked til alle brugere — må aldrig fælde selve underskriften
  let notified = 0;
  if (newClientDoc) {
    try {
      notified = await notifyUsersContractSigned({
        clientName: String(newClientDoc.name ?? invite.clientName ?? "Ny kunde"),
        clientSlug: String(newClientDoc.slug ?? ""),
        contractLabel: String(contract.label ?? "Samarbejdsaftale"),
        signerName,
        clientCreated,
        isTest: Boolean(contract.isTest),
      });
    } catch {
      /* notifikationer er best effort */
    }
  }

  return {
    ok: true,
    status: "signed",
    signedAt: signedAt.toISOString(),
    signerName,
    clientCreated,
    notifiedUsers: notified,
    evidence: buildEvidenceFromInvite(invite, contract),
    signature: {
      name: signerName,
      email: String(invite.signerEmail ?? "").toLowerCase(),
      title: typeof input.signerTitle === "string" ? input.signerTitle.trim() : "",
      company: typeof input.signerCompany === "string" ? input.signerCompany.trim() : "",
      signedAt: signedAt.toISOString(),
      ip: typeof input.ipAddress === "string" ? input.ipAddress.slice(0, 128) : "",
      hash: documentHash,
    },
  };
}

/**
 * @param {{
 *   contractId: string;
 *   action: 'pause' | 'close' | 'activate';
 *   includeTest?: boolean;
 * }} input
 */
export async function updateContractLifecycle(input) {
  await connectDb();
  const id = String(input.contractId ?? "").trim();
  /** @type {RawDoc[]} */
  const keyOrId = [];
  if (mongoose.Types.ObjectId.isValid(id)) keyOrId.push({ _id: new mongoose.Types.ObjectId(id) });
  keyOrId.push({ key: id });

  const contract = await Contract.findOne({ $or: keyOrId });
  if (!contract) return { error: "Ikke fundet", status: 404 };

  if (input.action === "pause") {
    contract.status = "paused";
  } else if (input.action === "close") {
    contract.status = "ended";
    if (!contract.endDate) contract.endDate = new Date();
  } else if (input.action === "activate") {
    if (!contract.signedAt) {
      return { error: "Kontrakten skal være underskrevet før den kan aktiveres", status: 400 };
    }
    contract.status = "active";
  } else {
    return { error: "Ukendt handling", status: 400 };
  }

  await contract.save();
  return { ok: true, status: contract.status };
}

/**
 * Renew: end current (or keep notice), clone as new pending version, return new contract id for send.
 * @param {{
 *   contractId: string;
 *   documentBodyMd?: string;
 *   label?: string;
 *   value?: number;
 *   includeTest?: boolean;
 * }} input
 */
export async function renewContract(input) {
  await connectDb();
  const id = String(input.contractId ?? "").trim();
  /** @type {RawDoc[]} */
  const keyOrId = [];
  if (mongoose.Types.ObjectId.isValid(id)) keyOrId.push({ _id: new mongoose.Types.ObjectId(id) });
  keyOrId.push({ key: id });

  const previous = await Contract.findOne({ $or: keyOrId });
  if (!previous) return { error: "Ikke fundet", status: 404 };

  previous.status = "ended";
  previous.endDate = previous.endDate ?? new Date();
  await previous.save();

  const nextVersion = (typeof previous.version === "number" ? previous.version : 1) + 1;
  const slug = String(previous.clientSlug ?? "");
  const key = `ctr-${slug || "client"}-v${nextVersion}-${Date.now().toString(36)}`;

  const documentBodyMd =
    typeof input.documentBodyMd === "string" && input.documentBodyMd.trim() ?
      input.documentBodyMd.trim()
    : String(previous.documentBodyMd ?? "");

  const renewed = await Contract.create({
    key,
    clientId: previous.clientId,
    clientSlug: previous.clientSlug,
    type: previous.type,
    label:
      typeof input.label === "string" && input.label.trim() ?
        input.label.trim()
      : `${String(previous.label ?? "Aftale")} (v${nextVersion})`,
    value:
      typeof input.value === "number" && Number.isFinite(input.value) ?
        input.value
      : previous.value,
    currency: previous.currency,
    startDate: new Date(),
    renewalDate: previous.renewalDate,
    status: "draft",
    termsSummary: documentBodyMd.slice(0, 280),
    documentBodyMd,
    noticeDays: previous.noticeDays,
    templateId: previous.templateId,
    version: nextVersion,
    previousContractId: previous._id,
    isTest: Boolean(previous.isTest),
  });

  return {
    ok: true,
    previousContractId: String(previous._id),
    contractId: String(renewed._id),
    contractKey: key,
    version: nextVersion,
    requiresResign: true,
  };
}
