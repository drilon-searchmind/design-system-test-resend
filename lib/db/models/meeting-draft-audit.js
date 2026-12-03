import mongoose from "mongoose";

import { MEETING_DRAFT_AUDIT_EVENTS } from "@/lib/crm/meeting-drafts";

const { Schema } = mongoose;

/**
 * Audit trail for meeting drafts. Never stores note/body content.
 */
const meetingDraftAuditSchema = new Schema(
  {
    draftId: { type: Schema.Types.ObjectId, ref: "MeetingDraft", required: true, index: true },
    actorUserId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    event: {
      type: String,
      enum: MEETING_DRAFT_AUDIT_EVENTS,
      required: true,
      index: true,
    },
    fromClientId: { type: Schema.Types.ObjectId, ref: "Client", default: null },
    toClientId: { type: Schema.Types.ObjectId, ref: "Client", default: null },
    suggestedClientId: { type: Schema.Types.ObjectId, ref: "Client", default: null },
    matchConfidence: { type: String, default: null },
    meta: { type: Schema.Types.Mixed, default: undefined },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

meetingDraftAuditSchema.index({ draftId: 1, createdAt: -1 });

const MeetingDraftAudit =
  mongoose.models.MeetingDraftAudit ?? mongoose.model("MeetingDraftAudit", meetingDraftAuditSchema);

export default MeetingDraftAudit;
