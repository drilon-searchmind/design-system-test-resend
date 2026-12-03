import mongoose from "mongoose";

import {
  MEETING_DRAFT_CONFIDENCE,
  MEETING_DRAFT_SOURCE_DEFAULT,
  MEETING_DRAFT_STATUSES,
} from "@/lib/crm/meeting-drafts";
import { isTestField } from "@/lib/db/schema/test-data-flag";

const { Schema } = mongoose;

const meetingDraftSchema = new Schema(
  {
    authorUserId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    source: { type: String, default: MEETING_DRAFT_SOURCE_DEFAULT, trim: true, index: true },
    /** Marker e.g. "<project_uuid>/<notes_doc_uuid>" — unique per author. */
    externalId: { type: String, required: true, trim: true },
    clientId: { type: Schema.Types.ObjectId, ref: "Client", default: null, index: true },
    suggestedClientId: { type: Schema.Types.ObjectId, ref: "Client", default: null, index: true },
    matchConfidence: {
      type: String,
      enum: MEETING_DRAFT_CONFIDENCE,
      required: false,
    },
    matchReason: { type: String, trim: true, default: "" },
    title: { type: String, required: true, trim: true },
    meetingDate: { type: Date, default: null, index: true },
    body: { type: String, required: true, default: "" },
    status: {
      type: String,
      enum: MEETING_DRAFT_STATUSES,
      default: "draft",
      index: true,
    },
    publishedNoteId: { type: Schema.Types.ObjectId, ref: "Note", default: null },
    publishedAt: { type: Date, default: null },
    publishedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    discardedAt: { type: Date, default: null, index: true },
    ...isTestField,
  },
  { timestamps: true },
);

meetingDraftSchema.index({ authorUserId: 1, externalId: 1 }, { unique: true });
meetingDraftSchema.index({ authorUserId: 1, status: 1, updatedAt: -1 });
meetingDraftSchema.index({ authorUserId: 1, clientId: 1, status: 1 });
meetingDraftSchema.index({ authorUserId: 1, suggestedClientId: 1, status: 1 });

const MeetingDraft =
  mongoose.models.MeetingDraft ?? mongoose.model("MeetingDraft", meetingDraftSchema);

export default MeetingDraft;
