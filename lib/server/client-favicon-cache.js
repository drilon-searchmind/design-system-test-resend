import mongoose from "mongoose";

import { faviconUrl, normalizeDomain, resolveClientDomain } from "@/lib/crm/client-domain";
import Client from "@/lib/db/models/client";
import ClientDomain from "@/lib/db/models/client-domain";
import { connectDb } from "@/lib/db/mongoose";

/** Re-fetch from Google at most this often when cache is ok. */
const OK_TTL_MS = 30 * 24 * 60 * 60 * 1000;
/** Retry missing/globe favicons sooner. */
const MISSING_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** Google's default globe placeholder is tiny (~ under this). */
const MIN_FAVICON_BYTES = 200;

/**
 * @param {unknown} at
 * @param {number} ttlMs
 */
function isFresh(at, ttlMs) {
  if (!(at instanceof Date) && (typeof at !== "string" || !at)) return false;
  const t = at instanceof Date ? at.getTime() : new Date(at).getTime();
  if (!Number.isFinite(t)) return false;
  return Date.now() - t < ttlMs;
}

/**
 * @param {string} key slug or ObjectId hex
 */
export async function findClientForFavicon(key) {
  const trimmed = String(key ?? "").trim();
  if (!trimmed) return null;
  await connectDb();
  /** @type {Record<string, unknown>} */
  const or = [{ slug: trimmed }];
  if (mongoose.Types.ObjectId.isValid(trimmed)) {
    or.push({ _id: new mongoose.Types.ObjectId(trimmed) });
  }
  return Client.findOne({ $or: or })
    .select("_id slug name logoInitials hue clickUpTaskName faviconData faviconContentType faviconDomain faviconStatus faviconFetchedAt")
    .exec();
}

/**
 * @param {import('mongoose').Document | Record<string, unknown>} clientDoc
 */
export async function resolvePrimaryDomainForClient(clientDoc) {
  const clientId = clientDoc?._id;
  if (!clientId) {
    return resolveClientDomain({
      clickUpTaskName:
        typeof clientDoc?.clickUpTaskName === "string" ? clientDoc.clickUpTaskName : null,
    });
  }
  const domains = await ClientDomain.find({ clientId })
    .sort({ isPrimary: -1, domain: 1 })
    .select("domain isPrimary")
    .lean()
    .exec();
  return resolveClientDomain({
    domains: (Array.isArray(domains) ? domains : []).map((d) => ({
      domain: String(d.domain ?? ""),
      isPrimary: Boolean(d.isPrimary),
    })),
    clickUpTaskName:
      typeof clientDoc.clickUpTaskName === "string" ? clientDoc.clickUpTaskName : null,
  });
}

/**
 * Clear stored favicon bytes (e.g. when primary domain changes).
 * @param {import('mongoose').Types.ObjectId | string} clientOid
 */
export async function clearClientFaviconCache(clientOid) {
  await connectDb();
  await Client.updateOne(
    { _id: clientOid },
    {
      $unset: {
        faviconData: 1,
        faviconContentType: 1,
        faviconDomain: 1,
        faviconStatus: 1,
        faviconFetchedAt: 1,
      },
    },
  ).exec();
}

/**
 * Fetch favicon once from Google and persist on the Client document.
 * @param {import('mongoose').Document} clientDoc mongoose doc (not lean)
 * @param {string} domain
 * @returns {Promise<{ ok: true; contentType: string; data: Buffer } | { ok: false; status: 'missing' }>}
 */
export async function refreshClientFavicon(clientDoc, domain) {
  const normalized = normalizeDomain(domain);
  if (!normalized) {
    await clearClientFaviconCache(clientDoc._id);
    return { ok: false, status: "missing" };
  }

  /** @type {Buffer | null} */
  let data = null;
  /** @type {string} */
  let contentType = "image/png";

  try {
    const res = await fetch(faviconUrl(normalized), {
      headers: { Accept: "image/*,*/*" },
      signal: AbortSignal.timeout(8_000),
      cache: "no-store",
    });
    if (res.ok) {
      const ct = res.headers.get("content-type") || "";
      if (ct.startsWith("image/") || ct.includes("octet-stream") || !ct) {
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length >= MIN_FAVICON_BYTES) {
          data = buf;
          contentType = ct.startsWith("image/") ? ct.split(";")[0].trim() : "image/png";
        }
      }
    }
  } catch {
    // network / timeout → treat as missing for this TTL window
  }

  const fetchedAt = new Date();
  if (data) {
    await Client.updateOne(
      { _id: clientDoc._id },
      {
        $set: {
          faviconData: data,
          faviconContentType: contentType,
          faviconDomain: normalized,
          faviconStatus: "ok",
          faviconFetchedAt: fetchedAt,
        },
      },
    ).exec();
    return { ok: true, contentType, data };
  }

  await Client.updateOne(
    { _id: clientDoc._id },
    {
      $set: {
        faviconDomain: normalized,
        faviconStatus: "missing",
        faviconFetchedAt: fetchedAt,
      },
      $unset: {
        faviconData: 1,
        faviconContentType: 1,
      },
    },
  ).exec();
  return { ok: false, status: "missing" };
}

/**
 * Return cached favicon bytes, refreshing from Google only on miss / domain change / TTL.
 * @param {string} clientKey
 * @returns {Promise<{ contentType: string; data: Buffer; domain: string } | null>}
 */
export async function getOrFetchClientFavicon(clientKey) {
  const clientDoc = await findClientForFavicon(clientKey);
  if (!clientDoc) return null;

  const domain = await resolvePrimaryDomainForClient(clientDoc);
  if (!domain) {
    if (clientDoc.faviconStatus || clientDoc.faviconData) {
      await clearClientFaviconCache(clientDoc._id);
    }
    return null;
  }

  const cachedDomain = typeof clientDoc.faviconDomain === "string" ? clientDoc.faviconDomain : "";
  const status = clientDoc.faviconStatus === "ok" || clientDoc.faviconStatus === "missing" ?
    clientDoc.faviconStatus
  : null;
  const fetchedAt = clientDoc.faviconFetchedAt;

  const domainMatches = cachedDomain === domain;
  const data =
    clientDoc.faviconData && Buffer.isBuffer(clientDoc.faviconData) ?
      clientDoc.faviconData
    : clientDoc.faviconData ?
      Buffer.from(clientDoc.faviconData)
    : null;

  if (domainMatches && status === "ok" && data?.length && isFresh(fetchedAt, OK_TTL_MS)) {
    return {
      contentType:
        typeof clientDoc.faviconContentType === "string" && clientDoc.faviconContentType ?
          clientDoc.faviconContentType
        : "image/png",
      data,
      domain,
    };
  }

  if (domainMatches && status === "missing" && isFresh(fetchedAt, MISSING_TTL_MS)) {
    return null;
  }

  const refreshed = await refreshClientFavicon(clientDoc, domain);
  if (!refreshed.ok) return null;
  return { contentType: refreshed.contentType, data: refreshed.data, domain };
}

