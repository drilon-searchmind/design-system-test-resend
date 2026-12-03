import mongoose from "mongoose";

const FilterPresetSchema = new mongoose.Schema(
  {
    /** User email (session) — presets are per bruger */
    userEmail: { type: String, required: true, index: true, lowercase: true, trim: true },
    /** Scope key e.g. clients-directory, contracts-directory */
    scope: { type: String, required: true, index: true, trim: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    rules: { type: [mongoose.Schema.Types.Mixed], default: [] },
    quickFilter: { type: String },
  },
  { timestamps: true },
);

FilterPresetSchema.index({ userEmail: 1, scope: 1, name: 1 });

export default mongoose.models.FilterPreset ||
  mongoose.model("FilterPreset", FilterPresetSchema);
