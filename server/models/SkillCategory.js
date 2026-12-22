const mongoose = require("mongoose");

const skillCategorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, unique: true, maxlength: 80 },
    slug: { type: String, required: true, trim: true, unique: true, lowercase: true },
    description: { type: String, default: "", trim: true, maxlength: 400 },
    skills: { type: [String], default: [] },
    isDefault: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.SkillCategory ||
  mongoose.model("SkillCategory", skillCategorySchema);
