import FilterPreset from "@/lib/db/models/filter-preset";
import { connectDb } from "@/lib/db/mongoose";

/**
 * @param {string} userEmail
 * @param {string} scope
 */
export async function listFilterPresetsForUser(userEmail, scope) {
  await connectDb();
  const email = String(userEmail || "").trim().toLowerCase();
  const sc = String(scope || "").trim();
  if (!email || !sc) return [];
  const docs = await FilterPreset.find({ userEmail: email, scope: sc })
    .sort({ updatedAt: -1 })
    .limit(40)
    .lean();
  return docs.map((d) => ({
    id: String(d._id),
    name: String(d.name ?? ""),
    rules: Array.isArray(d.rules) ? d.rules : [],
    quickFilter: typeof d.quickFilter === "string" ? d.quickFilter : undefined,
    updatedAt: d.updatedAt instanceof Date ? d.updatedAt.toISOString() : new Date().toISOString(),
    source: /** @type {'server'} */ ("server"),
  }));
}

/**
 * @param {string} userEmail
 * @param {{ scope: string; name: string; rules: unknown[]; quickFilter?: string }} body
 */
export async function createFilterPreset(userEmail, body) {
  await connectDb();
  const email = String(userEmail || "").trim().toLowerCase();
  const scope = String(body.scope || "").trim();
  const name = String(body.name || "").trim().slice(0, 80);
  if (!email || !scope || !name) {
    return { error: "Mangler scope eller navn", status: 400 };
  }
  const rules = Array.isArray(body.rules) ? body.rules : [];
  const doc = await FilterPreset.create({
    userEmail: email,
    scope,
    name,
    rules,
    quickFilter: typeof body.quickFilter === "string" ? body.quickFilter : undefined,
  });
  return {
    preset: {
      id: String(doc._id),
      name: doc.name,
      rules: doc.rules,
      quickFilter: doc.quickFilter,
      updatedAt: doc.updatedAt.toISOString(),
      source: "server",
    },
  };
}

/**
 * @param {string} userEmail
 * @param {string} presetId
 */
export async function deleteFilterPreset(userEmail, presetId) {
  await connectDb();
  const email = String(userEmail || "").trim().toLowerCase();
  if (!email || !presetId) return { error: "Mangler id", status: 400 };
  const res = await FilterPreset.deleteOne({ _id: presetId, userEmail: email });
  if (!res.deletedCount) return { error: "Ikke fundet", status: 404 };
  return { ok: true };
}
