import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  REDACTION_PLACEHOLDER,
  applyRedaction,
  draftMatchesClient,
  isPendingDraft,
  sanitizeMatchConfidence,
  stripForbiddenDraftWriteFields,
} from "./meeting-drafts.js";

describe("stripForbiddenDraftWriteFields", () => {
  it("removes status and published fields so POST/PATCH cannot publish", () => {
    const cleaned = stripForbiddenDraftWriteFields({
      title: "Møde",
      body: "Noter",
      status: "published",
      publishedNoteId: "n1",
      published_note_id: "n2",
      publishedAt: "2026-01-01",
      published_at: "2026-01-01",
      publishedBy: "u1",
      published_by: "u2",
      authorUserId: "attacker",
      author_user_id: "attacker2",
      clientId: "c1",
    });
    assert.equal(cleaned.title, "Møde");
    assert.equal(cleaned.body, "Noter");
    assert.equal(cleaned.clientId, "c1");
    assert.equal("status" in cleaned, false);
    assert.equal("publishedNoteId" in cleaned, false);
    assert.equal("published_note_id" in cleaned, false);
    assert.equal("publishedAt" in cleaned, false);
    assert.equal("published_at" in cleaned, false);
    assert.equal("publishedBy" in cleaned, false);
    assert.equal("published_by" in cleaned, false);
    assert.equal("authorUserId" in cleaned, false);
    assert.equal("author_user_id" in cleaned, false);
  });

  it("returns empty object for non-objects", () => {
    assert.deepEqual(stripForbiddenDraftWriteFields(null), {});
    assert.deepEqual(stripForbiddenDraftWriteFields("x"), {});
  });
});

describe("applyRedaction", () => {
  it("replaces the selected range with [fjernet]", () => {
    const next = applyRedaction("Hej hemmelig tekst slut", { start: 4, end: 18 });
    assert.equal(next, `Hej ${REDACTION_PLACEHOLDER} slut`);
  });

  it("is a no-op when range is empty", () => {
    assert.equal(applyRedaction("abc", { start: 1, end: 1 }), "abc");
  });
});

describe("draftMatchesClient", () => {
  it("matches chosen or suggested client for per-customer counts", () => {
    assert.equal(draftMatchesClient({ clientId: "a", suggestedClientId: "b" }, "a"), true);
    assert.equal(draftMatchesClient({ clientId: null, suggestedClientId: "b" }, "b"), true);
    assert.equal(draftMatchesClient({ clientId: "a", suggestedClientId: "b" }, "c"), false);
    assert.equal(draftMatchesClient({ clientId: "a" }, ""), false);
  });
});

describe("isPendingDraft", () => {
  it("only draft status counts as pending", () => {
    assert.equal(isPendingDraft({ status: "draft" }), true);
    assert.equal(isPendingDraft({ status: "published" }), false);
    assert.equal(isPendingDraft({ status: "discarded" }), false);
  });
});

describe("sanitizeMatchConfidence", () => {
  it("accepts high|medium|low only", () => {
    assert.equal(sanitizeMatchConfidence("high"), "high");
    assert.equal(sanitizeMatchConfidence("MEDIUM"), "medium");
    assert.equal(sanitizeMatchConfidence("low"), "low");
    assert.equal(sanitizeMatchConfidence("nope"), null);
  });
});
