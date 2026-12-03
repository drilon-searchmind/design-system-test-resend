import { createJiti } from "jiti";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const jiti = createJiti(import.meta.url, { alias: { "@": root } });
const { connectDb } = await jiti.import(join(root, "lib/db/mongoose.js"));
const { TEST_CUSTOMER_SLUG } = await jiti.import(join(root, "lib/server/seed-test-customer.js"));

const EXTERNAL_ID = "test-kladde-1337-crm-demo/notes-demo-001";
const TITLE = "Test: 1337 CRM action points";

await connectDb();
const db = mongoose.connection.db;

const user = await db.collection("users").findOne({ email: "dbr@searchmind.dk" });
if (!user?._id) {
  console.error("User dbr@searchmind.dk not found");
  process.exit(1);
}
const client = await db.collection("clients").findOne({ slug: TEST_CUSTOMER_SLUG });
if (!client?._id) {
  console.error("Testkunde not found — seed the test customer first");
  process.exit(1);
}

const note = await db.collection("notes").findOne({ source: "claude_meetings" });
const sourceBody = String(note?.body ?? "");
const body = (
  sourceBody ||
  `[Claude Meetings: ${EXTERNAL_ID}]
Møde: ${TITLE}
Dato: 2026-12-02
Kilde: Claude Meetings, genereret af Claude. Gennemse før brug.

Resumé
Teamet gennemgik Searchminds nye 1337 OS/CRM: mødenoter der fører til opgaver, fjernelse af timebudgetter, margenberegning og kontraktsigneringsflow.

Action items
- Fix margenberegningen (ejer: Drilon Braha)
- Gør budget og tidsforbrug horisontalt (ejer: Drilon Braha)
`
)
  .replace(/\[Claude Meetings:[^\]]+\]/, `[Claude Meetings: ${EXTERNAL_ID}]`)
  .replace(/Møde:\s*.+/m, `Møde: ${TITLE}`);

const now = new Date();
const payload = {
  authorUserId: user._id,
  source: "claude_meetings",
  externalId: EXTERNAL_ID,
  clientId: client._id,
  suggestedClientId: client._id,
  matchConfidence: "high",
  matchReason: "Testkladde til Testkunde ApS (kopieret fra Claude-møde, nyt navn)",
  title: TITLE,
  meetingDate: new Date("2026-12-02T13:00:00.000Z"),
  body,
  status: "draft",
  isTest: true,
  publishedNoteId: null,
  publishedAt: null,
  publishedBy: null,
  discardedAt: null,
  updatedAt: now,
};

const existing = await db.collection("meetingdrafts").findOne({
  authorUserId: user._id,
  externalId: EXTERNAL_ID,
});

if (existing) {
  await db.collection("meetingdrafts").updateOne({ _id: existing._id }, { $set: payload });
  console.log("updated draft", String(existing._id));
} else {
  const inserted = await db.collection("meetingdrafts").insertOne({ ...payload, createdAt: now });
  console.log("created draft", String(inserted.insertedId));
}

process.exit(0);
